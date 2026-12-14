"""Milestone 4 QA - the UAT compile script (UAT-xx). Data here is synthetic and exists only inside these tests."""

import importlib.util
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[4] / 'ops' / 'compile_uat.py'
spec = importlib.util.spec_from_file_location('compile_uat', SCRIPT)
uat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(uat)

HEADER = 'tester,role,scenario_id,result,ease_1_5,satisfaction_1_5,comments\n'


def write(tmp_path, name, text):
    path = tmp_path / name
    path.write_text(text, encoding='utf-8')
    return str(path)


def results(tmp_path, rows):
    return uat.parse_results(uat.read_rows(write(tmp_path, 'r.csv', HEADER + rows)))


def test_UAT_01_satisfaction_counts_ratings_of_4_and_5(tmp_path):
    rows, problems = results(tmp_path, 'a,developer,D1,PASS,5,4,\nb,qa,Q1,PASS,3,5,\nc,manager,M1,FAIL,2,1,\n')
    assert problems == []
    overall = uat.summarise(rows, [])['overall']
    assert overall['ratings'] == 6 and overall['csat'] == 50.0          # 4,5,5 of 5,4,3,5,2,1 -> 3/6
    assert overall['mean_percent'] == round(100 * (5 + 4 + 3 + 5 + 2 + 1) / 6 / 5, 1)


def test_UAT_02_target_is_85_percent_inclusive(tmp_path):
    ok = 'a,qa,Q1,PASS,5,5,\n' * 17 + 'a,qa,Q2,PASS,3,3,\n' * 3   # 34 of 40 ratings are 4-5? -> 85.0 exactly
    rows, _ = results(tmp_path, ok)
    summary = uat.summarise(rows, [])
    assert summary['overall']['csat'] == 85.0 and summary['meets_target'] is True
    rows, _ = results(tmp_path, ok + 'a,qa,Q3,PASS,3,3,\n')
    assert uat.summarise(rows, [])['meets_target'] is False


def test_UAT_03_bad_rows_are_reported_not_counted(tmp_path):
    rows, problems = results(tmp_path, 'a,developer,D1,PASS,5,5,\nb,hacker,D1,PASS,5,5,\nc,qa,Q1,MAYBE,5,5,\nd,qa,Q1,PASS,9,5,\ne,qa,Q1,PASS,,5,\n,qa,Q1,PASS,5,5,\n')
    assert len(rows) == 1 and len(problems) == 5
    assert any('hacker' in p or 'role' in p for p in problems)


def test_UAT_04_blocked_scenario_may_have_no_rating_and_is_not_a_zero(tmp_path):
    rows, problems = results(tmp_path, 'a,qa,Q1,BLOCKED,,,env down\nb,qa,Q2,PASS,5,5,\n')
    assert problems == [] and uat.summarise(rows, [])['overall']['ratings'] == 2


def test_UAT_05_blank_lines_and_bom_are_tolerated(tmp_path):
    path = write(tmp_path, 'r.csv', '﻿' + HEADER + '\na,qa,Q1,PASS,4,4,\n,,,,,,\n')
    rows, problems = uat.parse_results(uat.read_rows(path))
    assert len(rows) == 1 and problems == []


def test_UAT_06_per_role_and_per_scenario_breakdown(tmp_path):
    rows, _ = results(tmp_path, 'a,developer,D1,PASS,5,5,\nb,developer,D1,FAIL,2,2,\nc,qa,Q1,PASS,4,4,\n')
    summary = uat.summarise(rows, [])
    assert summary['by_role']['DEVELOPER']['pass_rate'] == 50.0 and summary['by_role']['DEVELOPER']['testers'] == 2
    assert summary['by_scenario']['D1'] == {'executions': 2, 'pass_rate': 50.0}


DEFECT_HEADER = 'id,reported_by,scenario_id,severity,summary,status,reported_on,resolved_on\n'


def test_UAT_07_defect_resolution_metrics(tmp_path):
    path = write(tmp_path, 'd.csv', DEFECT_HEADER +
                 'U1,a,D1,HIGH,x,RESOLVED,2026-12-01,2026-12-03\nU2,a,D2,LOW,y,RESOLVED,2026-12-01,2026-12-02\n'
                 'U3,b,Q1,CRITICAL,z,OPEN,2026-12-02,\nU4,b,Q2,LOW,w,WONT_FIX,2026-12-02,\n')
    defects, problems = uat.parse_defects(uat.read_rows(path))
    assert problems == []
    metrics = uat.summarise([], defects)['defects']
    assert metrics['total'] == 4 and metrics['resolved'] == 2 and metrics['resolution_rate'] == 50.0
    assert metrics['avg_days_to_resolve'] == 1.5 and metrics['open_by_severity']['CRITICAL'] == 1


@pytest.mark.parametrize('row', [
    'U1,a,D1,BAD,x,OPEN,2026-12-01,',
    'U1,a,D1,HIGH,x,DONE,2026-12-01,',
    'U1,a,D1,HIGH,x,OPEN,01/12/2026,',
    'U1,a,D1,HIGH,x,RESOLVED,2026-12-05,2026-12-01',
    'U1,a,D1,HIGH,x,RESOLVED,2026-12-01,',
])
def test_UAT_08_bad_defect_rows_are_reported(tmp_path, row):
    defects, problems = uat.parse_defects(uat.read_rows(write(tmp_path, 'd.csv', DEFECT_HEADER + row + '\n')))
    assert defects == [] and len(problems) == 1


def test_UAT_09_empty_input_says_no_data_instead_of_crashing(tmp_path):
    summary = uat.summarise([], [])
    text = uat.render_markdown(summary, [])
    assert 'NO DATA' in text and summary['overall']['csat'] is None


def test_UAT_10_cli_writes_summary_and_signals_data_problems(tmp_path):
    good = write(tmp_path, 'r.csv', HEADER + 'a,qa,Q1,PASS,5,5,\n')
    output = tmp_path / 'out.md'
    assert uat.main([good, '-o', str(output)]) == 0
    assert 'MET' in output.read_text(encoding='utf-8')
    bad = write(tmp_path, 'bad.csv', HEADER + 'a,qa,Q1,PASS,9,5,\n')
    assert uat.main([bad, '-o', str(output)]) == 1
    assert 'NOT counted' in output.read_text(encoding='utf-8')


def test_UAT_11_blank_templates_produce_a_no_data_summary():
    templates = SCRIPT.parent.parent / 'docs' / 'uat' / 'templates'
    rows, problems = uat.parse_results(uat.read_rows(templates / 'uat_results.csv'))
    assert rows == [] and problems == []
