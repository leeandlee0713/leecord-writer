#!/usr/bin/env python3
"""AI킬러 판별 모델 학습 → assets/aikiller-model.js 생성.

특징 계산은 assets/aikiller.js 의 extract() 를 Node로 그대로 불러 쓰므로,
브라우저와 학습이 항상 같은 특징을 봅니다.

준비 (한 번):
  pip install scikit-learn numpy
  git clone --depth 1 https://github.com/Shinwoo-Park/katfishnet.git data/katfish          # 한국어 (ACL 2025)
  git clone --depth 1 https://github.com/vivek3141/ghostbuster-data.git data/ghostbuster    # 영어 (CC BY 3.0)
  (data/ 는 .gitignore 대상)
실행:
  python3 tools/train_aikiller.py            # 학습·평가 후 assets/aikiller-model.js 갱신
  python3 tools/train_aikiller.py --extra my.jsonl   # 내 글 추가 ({"text":..., "label":0 사람|1 AI})
그다음 python3 tools/build.py 로 dist/ 갱신.
"""
from __future__ import annotations

import argparse
import json
import os
import random
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, roc_curve
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent

NODE_SCRIPT = r"""
const fs = require("fs");
const K = require(process.argv[2]);
const rows = fs.readFileSync(process.argv[3], "utf8").split("\n").filter(Boolean).map(JSON.parse);
const out = [];
for (const r of rows) {
  const f = K.extract(r.text, r.lang).features;
  out.push({ f, ng: K.ngramVector(r.text, r.lang) });
}
fs.writeFileSync(process.argv[4], JSON.stringify(out));
"""


def load_katfish(root):
    out = []
    d = Path(root) / "katfish_dataset"
    for genre in ("essay", "poetry", "abstract"):
        p = d / f"{genre}.jsonl"
        if p.exists():
            for line in p.open(encoding="utf-8"):
                r = json.loads(line)
                if r.get("text", "").strip():
                    out.append(dict(text=r["text"], label=int(r["label"]), source=r.get("written_by", "?"), domain=genre))
    return out


def load_ghostbuster(root, limit):
    out = []
    for dom in ("essay", "wp"):
        for src, lab in (("human", 0), ("gpt", 1), ("claude", 1)):
            d = Path(root) / dom / src
            if d.is_dir():
                for fp in d.glob("*.txt"):
                    t = fp.read_text(encoding="utf-8", errors="ignore").strip()
                    if len(t) > 50:
                        out.append(dict(text=t, label=lab, source=src, domain=dom))
    random.Random(0).shuffle(out)
    return out[:limit]


def split_sents(t):
    import re
    return [s.strip() for s in re.split(r"(?<=[.!?。？！…])\s+|\n+", t.strip()) if s.strip()]


def augment(samples, seed=0):
    rng = random.Random(seed)
    rows = []
    for g, s in enumerate(samples):
        rows.append(dict(s, group=g, chunk=False))
        ss = split_sents(s["text"])
        if len(ss) >= 7:
            for _ in range(2):
                k = rng.randint(3, 6)
                i = rng.randint(0, len(ss) - k)
                rows.append(dict(s, text=" ".join(ss[i:i + k]), group=g, chunk=True))
    return rows


def js_features(rows, lang):
    with tempfile.TemporaryDirectory() as td:
        inp, outp, js = Path(td, "in.jsonl"), Path(td, "out.json"), Path(td, "f.js")
        inp.write_text("\n".join(json.dumps({"text": r["text"], "lang": lang}, ensure_ascii=False) for r in rows), encoding="utf-8")
        js.write_text(NODE_SCRIPT, encoding="utf-8")
        subprocess.run(["node", str(js), str(ROOT / "assets" / "aikiller.js"), str(inp), str(outp)], check=True)
        res = json.loads(outp.read_text(encoding="utf-8"))
    feats = [r["f"] for r in res]
    names = sorted(feats[0])
    X = np.nan_to_num(np.array([[f.get(n, 0.0) for n in names] for f in feats], dtype=float))
    from scipy.sparse import csr_matrix
    rows_i, cols, vals = [], [], []
    for i, r in enumerate(res):
        for k, v in r["ng"]:
            rows_i.append(i); cols.append(k); vals.append(v)
    N = csr_matrix((vals, (rows_i, cols)), shape=(len(res), 1 << 18))
    return X, names, N


class Model:
    def __init__(self):
        self.sc = StandardScaler()
        self.lr = LogisticRegression(C=0.5, max_iter=4000, class_weight="balanced")
        self.gb = HistGradientBoostingClassifier(max_iter=200, learning_rate=0.08, max_leaf_nodes=15,
                                                 l2_regularization=1.0, class_weight="balanced", random_state=0)

    def fit(self, X, y):
        self.lr.fit(self.sc.fit_transform(X), y)
        self.gb.fit(X, y)
        return self

    def proba(self, X):
        return (self.lr.predict_proba(self.sc.transform(X))[:, 1] + self.gb.predict_proba(X)[:, 1]) / 2


NG_C = 8.0


def ng_model():
    return LogisticRegression(C=NG_C, max_iter=3000, class_weight="balanced", solver="liblinear")


def logit(p):
    p = np.clip(p, 1e-5, 1 - 1e-5)
    return np.log(p / (1 - p))


def evaluate(X, N, y, groups, chunk, src, dom):
    """문체 모델(X)과 글자 n-gram 모델(N)을 교차검증하고, 두 점수를 합치는 스태킹 가중치를 구한다."""
    res = {}
    full = ~chunk
    p_style, z_ng = np.zeros(len(y)), np.zeros(len(y))
    for tr, te in StratifiedGroupKFold(5, shuffle=True, random_state=0).split(X, y, groups):
        p_style[te] = Model().fit(X[tr], y[tr]).proba(X[te])
        z_ng[te] = ng_model().fit(N[tr], y[tr]).decision_function(N[te])
    S = np.column_stack([logit(p_style), z_ng])
    stack = LogisticRegression(class_weight="balanced").fit(S[full], y[full])
    # 스태킹 자체도 교차검증으로 평가
    p = np.zeros(len(y))
    for tr, te in StratifiedGroupKFold(5, shuffle=True, random_state=1).split(S, y, groups):
        p[te] = LogisticRegression(class_weight="balanced").fit(S[tr], y[tr]).predict_proba(S[te])[:, 1]
    res["style_only_auroc"] = roc_auc_score(y[full], p_style[full])
    res["ngram_only_auroc"] = roc_auc_score(y[full], z_ng[full])
    res["cv_auroc"] = roc_auc_score(y[full], p[full])
    res["cv_acc"] = float(((p[full] > 0.5) == y[full]).mean())
    res["human_false_positive"] = float(((p > 0.5) & (y == 0) & full).sum() / ((y == 0) & full).sum())
    fpr, tpr, _ = roc_curve(y[full], p[full])
    res["ai_recall_at_5pct_fp"] = float(tpr[fpr <= 0.05].max())
    res["chunk_auroc"] = roc_auc_score(y[chunk], p[chunk]) if chunk.any() and len(set(y[chunk])) > 1 else None

    def combo(tr, te):
        a = Model().fit(X[tr], y[tr]).proba(X[te])
        b = ng_model().fit(N[tr], y[tr]).decision_function(N[te])
        return stack.predict_proba(np.column_stack([logit(a), b]))[:, 1]

    rng = np.random.RandomState(0)
    hg = np.array(sorted(set(groups[src == "human"])))
    held = set(rng.choice(hg, size=len(hg) // 5, replace=False))
    hh = np.array([g in held for g in groups])
    for s in sorted(set(src) - {"human"}):
        tr, te = (src != s) & ~hh, ((src == s) | hh) & full
        if len(set(y[te])) == 2:
            res[f"unseen_model:{s}"] = roc_auc_score(y[te], combo(tr, te))
    for d in sorted(set(dom)):
        tr, te = dom != d, (dom == d) & full
        if len(set(dom)) > 1 and len(set(y[te])) == 2 and len(set(y[tr])) == 2:
            res[f"unseen_genre:{d}"] = roc_auc_score(y[te], combo(tr, te))
    res = {k: (round(v, 4) if isinstance(v, float) else v) for k, v in res.items()}
    return res, stack


def export(model: Model, names, metrics, n, ng=None, stack=None, prune=0.2):
    nodes_all = []
    for it in model.gb._predictors:
        t = it[0]
        nodes = [[int(nd["is_leaf"]), int(nd["feature_idx"]), float(nd["num_threshold"]),
                  int(nd["left"]), int(nd["right"]), round(float(nd["value"]), 6)] for nd in t.nodes]
        nodes_all.append(nodes)
    return {
        "features": names,
        "lr": {"mean": model.sc.mean_.round(8).tolist(), "scale": np.where(model.sc.scale_ == 0, 1, model.sc.scale_).round(8).tolist(),
               "coef": model.lr.coef_[0].round(6).tolist(), "intercept": round(float(model.lr.intercept_[0]), 6)},
        "gb": {"baseline": float(np.ravel(model.gb._baseline_prediction)[0]), "trees": nodes_all},
        "metrics": dict(metrics, n_texts=n),
        **({"ng": {"intercept": round(float(ng.intercept_[0]), 6),
                   "w": {int(i): round(float(w), 4) for i, w in enumerate(ng.coef_[0]) if abs(w) >= prune}},
            "stack": [round(float(stack.intercept_[0]), 6)] + [round(float(c), 6) for c in stack.coef_[0]]}
           if ng is not None else {}),
    }


def train(lang, samples):
    rows = augment(samples)
    print(f"[{lang}] 글 {len(samples)}편 → 학습 행 {len(rows)}개, 특징 계산 중 (Node)…")
    X, names, N = js_features(rows, lang)
    y = np.array([r["label"] for r in rows])
    groups = np.array([r["group"] for r in rows])
    chunk = np.array([r["chunk"] for r in rows])
    src = np.array([r["source"] for r in rows])
    dom = np.array([r["domain"] for r in rows])
    metrics, stack = evaluate(X, N, y, groups, chunk, src, dom)
    print(f"[{lang}] " + json.dumps(metrics, ensure_ascii=False))
    model = Model().fit(X, y)
    ng = ng_model().fit(N, y)
    exp = export(model, names, metrics, len(samples), ng, stack)
    print(f"[{lang}] n-gram 가중치 {len(exp['ng']['w']):,}개 사용")
    # Python 예측(가지치기한 가중치 기준)과 JS 예측이 같은지 확인
    k = min(200, len(rows))
    w = np.zeros(1 << 18)
    for i, v in exp["ng"]["w"].items():
        w[i] = v
    z = N[:k] @ w + exp["ng"]["intercept"]
    b0, b1, b2 = exp["stack"]
    p_py = 1 / (1 + np.exp(-(b0 + b1 * logit(model.proba(X[:k])) + b2 * z)))
    with tempfile.TemporaryDirectory() as td:
        mp = Path(td, "m.json"); mp.write_text(json.dumps(exp), encoding="utf-8")
        tp = Path(td, "t.json"); tp.write_text(json.dumps([r["text"] for r in rows[:k]], ensure_ascii=False), encoding="utf-8")
        js = Path(td, "c.js")
        js.write_text("const K=require(process.argv[2]);const m=require(process.argv[3]);const T=require(process.argv[4]);"
                      f"console.log(JSON.stringify(T.map(t=>K.combine(m,K.predictVector(m,K.vectorize(m,K.extract(t,'{lang}').features)),K.ngramVector(t,'{lang}')))));",
                      encoding="utf-8")
        r = subprocess.run(["node", str(js), str(ROOT / "assets" / "aikiller.js"), str(mp), str(tp)], check=True,
                           capture_output=True, text=True)
        pj = np.array(json.loads(r.stdout))
    diff = float(np.abs(pj - p_py).max())
    print(f"[{lang}] JS·Python 예측 최대 차이 {diff:.2e}")
    assert diff < 1e-3, "JS 모델 계산이 Python과 다릅니다"
    return exp


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--katfish", default=str(ROOT / "data" / "katfish"))
    ap.add_argument("--ghostbuster", default=str(ROOT / "data" / "ghostbuster"))
    ap.add_argument("--extra", action="append", default=[])
    ap.add_argument("--en-limit", type=int, default=3000)
    a = ap.parse_args()
    extra = []
    for p in a.extra:
        for line in open(p, encoding="utf-8"):
            if line.strip():
                r = json.loads(line)
                extra.append(dict(text=r["text"], label=int(r["label"]), source=r.get("source", "user"), domain=r.get("domain", "user")))
    import re
    is_ko = lambda t: len(re.findall(r"[가-힣]", t)) >= 0.5 * len(re.findall(r"[A-Za-z]", t)) and re.search(r"[가-힣]", t)
    model = {
        "ko": train("ko", load_katfish(a.katfish) + [s for s in extra if is_ko(s["text"])]),
        "en": train("en", load_ghostbuster(a.ghostbuster, a.en_limit) + [s for s in extra if not is_ko(s["text"])]),
    }
    out = ROOT / "assets" / "aikiller-model.js"
    out.write_text("/* 자동 생성 파일 — tools/train_aikiller.py 로 다시 만드세요. 학습 데이터: KatFish(한국어), Ghostbuster(영어, CC BY 3.0) */\n"
                   "window.AIKILLER_MODEL = " + json.dumps(model, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"[ok] {out.relative_to(ROOT)} ({out.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
