"""Ranking quality guard on the labelled evaluation set (eval/), runnable without the real model.

A bag-of-words embedder stands in for MiniLM, so these floors are lower than the real
numbers (python -m scripts.evaluate_retrieval). If a change drops below them, ranking broke.
"""
import pytest

import scripts.evaluate_retrieval as ev
from src.library.store import ResumeLibrary
from src.rag.chunking import approx_tokens
from tests.fakes_analysis import fake_encode

pytestmark = pytest.mark.skipif(
    not (ev.EVAL / "labels.csv").exists(),
    reason="Private eval/ dataset not present",
)


class BagOfWordsModel:
    encode = staticmethod(lambda texts: fake_encode(list(texts)))
    count_tokens = staticmethod(approx_tokens)


@pytest.fixture(scope="module")
def setup(tmp_path_factory):
    library = ResumeLibrary(directory=ev.EVAL / "resumes", storage_dir=tmp_path_factory.mktemp("lib"),
                            model=BagOfWordsModel())
    library.sync()
    return library, ev.load_labels(), ev.load_jobs()


def test_eval_set_is_complete(setup):
    library, labels, jobs = setup
    assert len(library.resumes()) == 30 and len(jobs) == 10
    assert all(len(grades) == 30 for grades in labels.values())


def test_ranking_with_ai_skills(setup):
    library, labels, jobs = setup
    _, overall = ev.evaluate(ev.rank_new(library, jobs, ev.OfflineJDParser(jobs)), labels)
    assert overall["recall@5"] >= 0.95 and overall["ndcg@10"] >= 0.85 and overall["top1"] >= 0.9


def test_ranking_with_keyword_fallback(setup):
    library, labels, jobs = setup
    _, overall = ev.evaluate(ev.rank_new(library, jobs, ev.Unavailable()), labels)
    assert overall["recall@5"] >= 0.9 and overall["ndcg@10"] >= 0.8 and overall["top1"] >= 0.9


def test_new_ranking_beats_the_old_pipeline(setup):
    library, labels, jobs = setup
    _, new = ev.evaluate(ev.rank_new(library, jobs, ev.OfflineJDParser(jobs)), labels)
    _, old = ev.evaluate(ev.rank_baseline(library, jobs), labels)
    assert new["ndcg@10"] > old["ndcg@10"] + 0.3


def test_different_jobs_give_different_rankings(setup):
    library, labels, jobs = setup
    rankings = ev.rank_new(library, jobs, ev.OfflineJDParser(jobs))
    tops = [ranked[0] for ranked in rankings.values()]
    assert len(set(tops)) == len(tops)          # every job has its own best candidate
