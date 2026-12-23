#!/usr/bin/env python3
"""
Compile UAT feedback into the numbers the final evaluation needs (Nandhini, Week 7).

    python ops/compile_uat.py docs/uat/templates/uat_results.csv [docs/uat/templates/uat_defects.csv] [-o docs/uat/UAT_Summary.md]

Inputs are plain CSV files filled in by testers (see docs/uat/UAT_Plan.md). Bad rows are REPORTED, never silently
dropped, so the satisfaction figure cannot be quietly inflated. Standard library only.

Satisfaction (CSAT)  = share of ratings that are 4 or 5   <- the >= 85% target uses this
Mean score           = average rating / 5
"""

import argparse
import csv
import sys
from collections import defaultdict
from datetime import date
from statistics import mean

ROLES = {'DEVELOPER', 'QA', 'MANAGER'}
RESULTS = {'PASS', 'FAIL', 'BLOCKED'}
SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']
DEFECT_STATUSES = {'OPEN', 'IN_PROGRESS', 'RESOLVED', 'WONT_FIX'}
TARGET = 85.0
RATING_COLUMNS = ('ease_1_5', 'satisfaction_1_5')


def read_rows(path):
    with open(path, newline='', encoding='utf-8-sig') as handle:
        return [{k.strip(): (v or '').strip() for k, v in row.items() if k} for row in csv.DictReader(handle)]


def parse_results(rows):
    """Return (valid_rows, problems). A row with a missing rating or bad value is a problem, not a zero."""
    valid, problems = [], []
    for number, row in enumerate(rows, start=2):  # row 1 is the header
        if not any(row.values()):
            continue  # blank line
        where = f'results row {number} ({row.get("tester") or "no tester"})'
        role, result = row.get('role', '').upper(), row.get('result', '').upper()
        if not row.get('tester') or not row.get('scenario_id'):
            problems.append(f'{where}: tester and scenario_id are required')
            continue
        if role not in ROLES:
            problems.append(f'{where}: role must be one of {sorted(ROLES)}, got "{row.get("role", "")}"')
            continue
        if result not in RESULTS:
            problems.append(f'{where}: result must be PASS, FAIL or BLOCKED, got "{row.get("result", "")}"')
            continue
        ratings, bad = {}, False
        for column in RATING_COLUMNS:
            raw = row.get(column, '')
            if raw == '' and result == 'BLOCKED':
                ratings[column] = None  # a blocked scenario may legitimately have no rating
                continue
            try:
                value = int(raw)
            except ValueError:
                value = 0
            if not 1 <= value <= 5:
                problems.append(f'{where}: {column} must be a whole number 1-5, got "{raw}"')
                bad = True
                break
            ratings[column] = value
        if bad:
            continue
        valid.append({'tester': row['tester'], 'role': role, 'scenario': row['scenario_id'], 'result': result,
                      **ratings, 'comments': row.get('comments', '')})
    return valid, problems


def parse_defects(rows):
    valid, problems = [], []
    for number, row in enumerate(rows, start=2):
        if not any(row.values()):
            continue
        where = f'defects row {number} ({row.get("id") or "no id"})'
        severity, status = row.get('severity', '').upper(), row.get('status', '').upper()
        if severity not in SEVERITIES:
            problems.append(f'{where}: severity must be one of {SEVERITIES}')
            continue
        if status not in DEFECT_STATUSES:
            problems.append(f'{where}: status must be one of {sorted(DEFECT_STATUSES)}')
            continue
        try:
            reported = date.fromisoformat(row['reported_on'])
            resolved = date.fromisoformat(row['resolved_on']) if row.get('resolved_on') else None
        except (KeyError, ValueError):
            problems.append(f'{where}: dates must be YYYY-MM-DD')
            continue
        if resolved and resolved < reported:
            problems.append(f'{where}: resolved_on is before reported_on')
            continue
        if status == 'RESOLVED' and not resolved:
            problems.append(f'{where}: RESOLVED needs resolved_on')
            continue
        valid.append({'id': row.get('id', ''), 'severity': severity, 'status': status, 'reported': reported, 'resolved': resolved})
    return valid, problems


def _pct(part, whole):
    return round(100 * part / whole, 1) if whole else None


def satisfaction(results):
    ratings = [r[c] for r in results for c in RATING_COLUMNS if r[c] is not None]
    if not ratings:
        return {'ratings': 0, 'csat': None, 'mean_percent': None}
    return {'ratings': len(ratings), 'csat': _pct(sum(1 for x in ratings if x >= 4), len(ratings)),
            'mean_percent': round(100 * mean(ratings) / 5, 1)}


def summarise(results, defects):
    by_role = {}
    for role in sorted({r['role'] for r in results}):
        subset = [r for r in results if r['role'] == role]
        by_role[role] = {
            'testers': len({r['tester'] for r in subset}), 'executions': len(subset),
            'pass_rate': _pct(sum(1 for r in subset if r['result'] == 'PASS'), len(subset)), **satisfaction(subset)}
    scenarios = defaultdict(list)
    for r in results:
        scenarios[r['scenario']].append(r)
    by_scenario = {s: {'executions': len(v), 'pass_rate': _pct(sum(1 for r in v if r['result'] == 'PASS'), len(v))}
                   for s, v in sorted(scenarios.items())}

    resolved = [d for d in defects if d['status'] == 'RESOLVED']
    days = [(d['resolved'] - d['reported']).days for d in resolved]
    open_by_severity = {s: sum(1 for d in defects if d['severity'] == s and d['status'] in ('OPEN', 'IN_PROGRESS')) for s in SEVERITIES}
    overall = satisfaction(results)
    return {
        'testers': len({r['tester'] for r in results}), 'executions': len(results),
        'pass_rate': _pct(sum(1 for r in results if r['result'] == 'PASS'), len(results)),
        'overall': overall, 'by_role': by_role, 'by_scenario': by_scenario,
        'defects': {'total': len(defects), 'resolved': len(resolved), 'resolution_rate': _pct(len(resolved), len(defects)),
                    'avg_days_to_resolve': round(mean(days), 1) if days else None, 'open_by_severity': open_by_severity},
        'meets_target': overall['csat'] is not None and overall['csat'] >= TARGET,
    }


def _v(value, suffix=''):
    return 'n/a' if value is None else f'{value}{suffix}'


def render_markdown(summary, problems):
    o, d = summary['overall'], summary['defects']
    lines = ['# BugFlow - UAT Summary', '',
             f'Compiled {date.today().isoformat()} from tester CSV files by `ops/compile_uat.py`.', '']
    if problems:
        lines += ['## Data problems (fix these and recompile: these rows are NOT counted)', ''] + [f'- {p}' for p in problems] + ['']
    verdict = ('NO DATA' if o['csat'] is None else ('MET' if summary['meets_target'] else 'NOT MET'))
    lines += ['## Result', '',
              '| Measure | Value |', '|---|---|',
              f'| Testers | {summary["testers"]} |', f'| Scenario executions | {summary["executions"]} |',
              f'| Scenario pass rate | {_v(summary["pass_rate"], "%")} |',
              f'| Satisfaction (ratings of 4-5) | {_v(o["csat"], "%")} from {o["ratings"]} ratings |',
              f'| Mean score | {_v(o["mean_percent"], "%")} |',
              f'| Target (>= {TARGET:g}% satisfied) | **{verdict}** |', '',
              '## By role', '', '| Role | Testers | Executions | Pass rate | Satisfaction | Mean score |', '|---|---|---|---|---|---|']
    for role, v in summary['by_role'].items():
        lines.append(f'| {role.title()} | {v["testers"]} | {v["executions"]} | {_v(v["pass_rate"], "%")} | {_v(v["csat"], "%")} | {_v(v["mean_percent"], "%")} |')
    lines += ['', '## By scenario', '', '| Scenario | Executions | Pass rate |', '|---|---|---|']
    for s, v in summary['by_scenario'].items():
        lines.append(f'| {s} | {v["executions"]} | {_v(v["pass_rate"], "%")} |')
    lines += ['', '## UAT defects and resolution', '',
              f'- Logged: {d["total"]}; resolved: {d["resolved"]} ({_v(d["resolution_rate"], "%")})',
              f'- Average days to resolve: {_v(d["avg_days_to_resolve"])}',
              '- Still open by severity: ' + ', '.join(f'{k.title()} {v}' for k, v in d['open_by_severity'].items()), '']
    return '\n'.join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('results')
    parser.add_argument('defects', nargs='?')
    parser.add_argument('-o', '--output')
    args = parser.parse_args(argv)

    results, problems = parse_results(read_rows(args.results))
    defects = []
    if args.defects:
        defects, defect_problems = parse_defects(read_rows(args.defects))
        problems += defect_problems
    text = render_markdown(summarise(results, defects), problems)
    if args.output:
        with open(args.output, 'w', encoding='utf-8') as handle:
            handle.write(text)
        print(f'Wrote {args.output}')
    else:
        print(text)
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
