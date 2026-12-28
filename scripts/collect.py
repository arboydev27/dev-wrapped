"""Collects every number used in the film into data/metrics.json.

Sources: GitHub (gh CLI), ccusage, local Claude Code logs, the YouTube Studio export.
Only totals are written: no prompt text, no private repository names.
Run:  uv run --with openpyxl scripts/collect.py      (or any python with openpyxl)
"""
import collections, datetime as D, glob, json, os, re, subprocess
from pathlib import Path
from zoneinfo import ZoneInfo
import openpyxl

ROOT = Path(__file__).resolve().parent.parent
Z = ZoneInfo("America/Chicago")
START, END = "2026-01-01", "2026-12-27"          # inclusive, local days
LOGIN = "arboydev27"
# Which repos count towards which project on the cards: {"Name": ["owner/repo", ...]}.
# Kept in a local file that isn't committed, because some of the repos are private.
PUBLIC = json.loads((ROOT / "scripts/projects.local.json").read_text())

def run(*a):
    return subprocess.run(a, capture_output=True, text=True, check=True).stdout
def gql(q, **v):
    a = ["gh", "api", "graphql", "-f", "query=" + q]
    for k, x in v.items():
        if x: a += ["-f", f"{k}={x}"]
    return json.loads(run(*a))["data"]
def local(ts): return D.datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(Z)
def inrange(d): return START <= d <= END

# ---------------------------------------------------------------- GitHub
cal = gql('query{viewer{contributionsCollection(from:"2026-01-01T00:00:00Z",to:"2026-12-27T23:59:59Z"){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}')
days = {d["date"]: d["contributionCount"] for w in cal["viewer"]["contributionsCollection"]["contributionCalendar"]["weeks"] for d in w["contributionDays"] if inrange(d["date"])}
months = [sum(c for d, c in days.items() if int(d[5:7]) == m) for m in range(1, 13)]

names = {r["nameWithOwner"] for r in json.loads(run("gh", "repo", "list", "--limit", "200", "--json", "nameWithOwner,pushedAt")) if r["pushedAt"] >= START}
for o in json.loads(run("gh", "api", "user/memberships/orgs")):
    names |= {r["full_name"] for r in json.loads(run("gh", "api", f"orgs/{o['organization']['login']}/repos?per_page=100")) if r["pushed_at"] >= START}
by = gql('query{viewer{contributionsCollection(from:"2026-01-01T00:00:00Z",to:"2026-12-27T23:59:59Z"){commitContributionsByRepository(maxRepositories:100){repository{nameWithOwner}}}}}')
names |= {r["repository"]["nameWithOwner"] for r in by["viewer"]["contributionsCollection"]["commitContributionsByRepository"]}

uid = gql("query{viewer{id}}")["viewer"]["id"]
Q = '''query($o:String!,$n:String!,$u:ID!,$c:String){repository(owner:$o,name:$n){defaultBranchRef{target{... on Commit{history(first:100,after:$c,author:{id:$u},since:"2026-01-01T06:00:00Z"){pageInfo{hasNextPage endCursor} nodes{oid authoredDate additions deletions parents{totalCount}}}}}}}}'''
commits = {}
for r in sorted(names):
    o, n = r.split("/"); cur = None
    while True:
        ref = gql(Q, o=o, n=n, u=uid, c=cur)["repository"]["defaultBranchRef"]
        if not ref: break
        h = ref["target"]["history"]
        for c in h["nodes"]:
            t = local(c["authoredDate"])
            if inrange(t.date().isoformat()): commits.setdefault(c["oid"], (t, r, c))
        if not h["pageInfo"]["hasNextPage"]: break
        cur = h["pageInfo"]["endCursor"]
hours = [0] * 24
for t, _, _ in commits.values(): hours[t.hour] += 1
per = collections.Counter(r for _, r, _ in commits.values())

# ---------------------------------------------------------------- agents: tokens (ccusage)
cc = json.loads(run("npx", "-y", "ccusage@20.1.4", "daily", "--json"))
rows = [r for r in cc["daily"] if inrange(r["period"])]
tok_days = {r["period"]: r["totalTokens"] for r in rows}
models = collections.Counter(); tools_used = set(); cache = 0
for r in rows:
    tools_used |= set(r["metadata"]["agents"]); cache += r["cacheReadTokens"]
    for b in r["modelBreakdowns"]:
        models[b["modelName"]] += b["inputTokens"] + b["outputTokens"] + b["cacheReadTokens"] + b["cacheCreationTokens"]

# ---------------------------------------------------------------- agents: Claude Code logs
def strip(s): return re.sub(r"<system-reminder[^>]*>.*?</system-reminder[^>]*>", "", s, flags=re.S).strip()
def text(c):
    if isinstance(c, str): return c
    return "\n".join(b.get("text", "") for b in c or [] if isinstance(b, dict) and b.get("type") == "text")
calls = collections.defaultdict(set); subs = collections.defaultdict(set); typed = {}; queued = {}; seen = set(); first = None
for f in glob.glob(os.path.expanduser("~/.claude/projects/**/*.jsonl"), recursive=True):
    sub = "/subagents/" in f or os.path.basename(f).startswith("agent-")
    for line in open(f, errors="ignore"):
        try: o = json.loads(line)
        except ValueError: continue
        ts, u = o.get("timestamp"), o.get("uuid")
        if not isinstance(ts, str): continue
        day = local(ts).date().isoformat()
        if not inrange(day): continue
        first = min(first or day, day)
        if o.get("type") == "assistant":
            if sub: subs[day].add(f)
            for b in (o.get("message") or {}).get("content") or []:
                if isinstance(b, dict) and b.get("type") == "tool_use": calls[day].add(b["id"])
        if sub or u in seen: continue
        seen.add(u)
        a = o.get("attachment") or {}
        if a.get("type") == "queued_command" and a.get("commandMode") == "prompt" and (a.get("origin") or {}).get("kind") == "human":
            p = strip(text(a.get("prompt")))
            if p: queued[u] = (f, p, day)
        if o.get("type") == "user" and not o.get("isMeta") and not o.get("isSidechain") and (o.get("origin") or {}).get("kind") == "human":
            p = strip(text((o.get("message") or {}).get("content")))
            if p: typed[u] = (f, p, day)
have = {(f, p) for f, p, _ in typed.values()}
prompts = [d for *_, d in typed.values()] + [d for f, p, d in queued.values() if (f, p) not in have]
pday = collections.Counter(prompts)
all_calls = set().union(*calls.values())

# ---------------------------------------------------------------- YouTube
wb = openpyxl.load_workbook(next(ROOT.glob("*.xlsx")), data_only=True)
t = [r for r in wb["Table data"].iter_rows(values_only=True)][1:]
total, vids = t[0], t[1:]
yt = dict(views=int(total[8]), watch_hours=round(total[9], 1), subscribers=int(total[10]), uploads=len(vids),
          uploaded_hours=round(sum(v[3] for v in vids) / 3600, 2),
          first_upload="2026-03-31", through=max(r[0] for r in list(wb["Chart data"].iter_rows(values_only=True))[1:]))

peak = max(tok_days, key=tok_days.get)
two_weeks = sum(v for d, v in tok_days.items() if "2026-10-03" <= d <= "2026-10-16")
out = dict(
    range=[START, END],
    github=dict(contributions=sum(days.values()), active_days=sum(1 for c in days.values() if c), months=months, days=days,
                best_day=max(days.items(), key=lambda x: x[1]), commits=len(commits), repos=len(per), hours=hours,
                night=sum(hours[:5]), projects={k: sum(per[r] for r in v) for k, v in PUBLIC.items()}),
    agents=dict(first_day=min(tok_days), tools=sorted(tools_used), tokens=sum(tok_days.values()), cache_read_share=round(cache / sum(tok_days.values()), 4),
                days=tok_days, peak=[peak, tok_days[peak]], two_weeks_oct_3_16=two_weeks, models=models.most_common(8),
                claude_code=dict(since=first, prompts=len(prompts), tool_calls=len(all_calls), subagents=len(set().union(*subs.values())),
                                 peak_prompts=pday[peak], peak_calls=len(calls[peak]), peak_subagents=len(subs[peak]), prompts_near_peak={d: pday[d] for d in ("2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30")})),
    youtube=yt)
(ROOT / "data").mkdir(exist_ok=True)
(ROOT / "data/metrics.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
show = json.loads(json.dumps(out)); show["github"].pop("days"); show["agents"].pop("days");
print(json.dumps(show, indent=1))
