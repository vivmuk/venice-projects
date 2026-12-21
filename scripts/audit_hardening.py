#!/usr/bin/env python3
"""Fleet hardening audit: fetch every catalogue app and flag the six legal traps.

Checks the live HTML of each Railway + Netlify app in ~/Projects/venice-projects/projects.json:
  1. Google Fonts / third-party assets loaded from someone else's server (GDPR IP leak)
  2. analytics / session-replay scripts
  3. email capture without visible unsubscribe language
  4. paid checkout / subscription wording without renewal terms
  5. age-gate language (only a flag; COPPA applies to child-directed services)
  6. DMCA / copyright contact

Usage: python3 audit_hardening.py [--json out.json]
"""
import json
import re
import sys
import urllib.request
import urllib.error
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse

CAT = Path.home() / "Projects" / "venice-projects" / "projects.json"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36"

GOOGLE_FONTS = {"fonts.googleapis.com", "fonts.gstatic.com"}
THIRD_PARTY_FONTS = {"use.typekit.net", "p.typekit.net", "fast.fonts.net", "cloud.typography.com",
                     "fonts.bunny.net", "kit.fontawesome.com", "use.fontawesome.com"}
TRACKERS = {
    "google-analytics.com": "Google Analytics", "googletagmanager.com": "Google Tag Manager",
    "plausible.io": "Plausible", "posthog.com": "PostHog", "hotjar.com": "Hotjar",
    "clarity.ms": "Microsoft Clarity", "sentry.io": "Sentry", "segment.com": "Segment",
    "segment.io": "Segment", "mixpanel.com": "Mixpanel", "amplitude.com": "Amplitude",
    "fullstory.com": "FullStory", "logrocket.com": "LogRocket", "smartlook.com": "Smartlook",
    "mouseflow.com": "Mouseflow", "crazyegg.com": "Crazy Egg", "matomo.cloud": "Matomo",
    "umami.is": "Umami", "vercel-scripts.com": "Vercel Analytics", "vercel-insights.com": "Vercel Analytics",
    "heapanalytics.com": "Heap", "intercom.io": "Intercom", "intercomcdn.com": "Intercom",
    "tiktok.com": "TikTok pixel", "facebook.net": "Meta pixel", "connect.facebook.net": "Meta pixel",
    "snap.licdn.com": "LinkedIn pixel", "static.ads-twitter.com": "X pixel",
}
PAYMENTS = {"js.stripe.com": "Stripe", "checkout.stripe.com": "Stripe Checkout", "lemonsqueezy.com": "Lemon Squeezy",
            "assets.lemonsqueezy.com": "Lemon Squeezy", "gumroad.com": "Gumroad", "paypal.com": "PayPal",
            "paypalobjects.com": "PayPal", "paddle.com": "Paddle", "cdn.paddle.com": "Paddle",
            "buy.stripe.com": "Stripe Checkout", "ko-fi.com": "Ko-fi", "buymeacoffee.com": "Buy Me a Coffee"}
CDNS = {"cdn.jsdelivr.net": "jsDelivr", "unpkg.com": "unpkg", "cdnjs.cloudflare.com": "cdnjs",
        "ajax.googleapis.com": "Google AJAX", "code.jquery.com": "jQuery CDN",
        "stackpath.bootstrapcdn.com": "BootstrapCDN", "cdn.tailwindcss.com": "Tailwind CDN",
        "cdn.skypack.dev": "Skypack", "esm.sh": "esm.sh", "cdn.sheetjs.com": "SheetJS CDN"}

EMAIL_CAPTURE = re.compile(r'type\s*=\s*["\']email["\']|newsletter|subscribe|waitlist|join the list', re.I)
UNSUB = re.compile(r'unsubscribe|opt[- ]out|reply STOP|mailing address', re.I)
SUBSCRIBE_PAY = re.compile(r'per month|/mo\b|/month|billed (monthly|annually|yearly)|recurring|subscription', re.I)
PAY_LINK = re.compile(r'stripe|lemonsqueezy|gumroad|paddle|paypal|ko-fi|buymeacoffee|checkout', re.I)
AGE = re.compile(r'18\+|are you (18|over)|date of birth|year of birth|parental consent|guardian', re.I)
DMCA = re.compile(r'dmca|copyright agent|takedown', re.I)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,*/*"})
    try:
        r = urllib.request.urlopen(req, timeout=25)
        raw = r.read(1_500_000)
        return {"status": r.status, "final": r.geturl(), "html": raw.decode("utf-8", "replace"), "bytes": len(raw)}
    except urllib.error.HTTPError as e:
        return {"status": e.code, "final": url, "html": "", "bytes": 0}
    except Exception as e:  # noqa: BLE001
        return {"status": 0, "final": url, "html": "", "bytes": 0, "error": repr(e)[:120]}


def audit(entry):
    name, url, group = entry
    base_host = urlparse(url).hostname or ""
    res = fetch(url)
    html = res["html"]
    hosts = sorted({h.lower() for h in re.findall(r'https?://([a-zA-Z0-9.-]+)', html)})
    hosts = [h for h in hosts if h != base_host and not h.endswith("." + base_host) and base_host not in h]

    def pick(table):
        return sorted({label for h in hosts for k, label in table.items() if h == k or h.endswith("." + k)})

    flags = {
        "google_fonts": [h for h in hosts if h in GOOGLE_FONTS],
        "third_party_fonts": sorted({h for h in hosts if h in THIRD_PARTY_FONTS}),
        "trackers": pick(TRACKERS),
        "payments": pick(PAYMENTS),
        "cdns": pick(CDNS),
        "external_other": sorted({h for h in hosts
                                  if h not in GOOGLE_FONTS and h not in THIRD_PARTY_FONTS
                                  and h not in TRACKERS and h not in PAYMENTS and h not in CDNS}),
        "email_capture": bool(EMAIL_CAPTURE.search(html)),
        "unsubscribe": bool(UNSUB.search(html)),
        "pay_wording": bool(SUBSCRIBE_PAY.search(html)),
        "pay_link": bool(PAY_LINK.search(html)),
        "age_gate": bool(AGE.search(html)),
        "dmca": bool(DMCA.search(html)),
    }
    return {"name": name, "url": url, "group": group, "status": res["status"], "final": res["final"],
            "bytes": res["bytes"], "title": (re.search(r"<title[^>]*>(.*?)</title>", html, re.S | re.I) or [None, ""])[1].strip()[:90] if html else "",
            "flags": flags}


def main():
    cat = json.loads(CAT.read_text())
    entries = [(e.get("name", "?"), e["url"], "railway") for e in cat.get("projects", []) if e.get("url")]
    entries += [(e.get("name", "?"), e["url"], "netlify") for e in cat.get("netlify_projects", []) if e.get("url")]
    if "--railway-domains" in sys.argv:
        rp = sys.argv[sys.argv.index("--railway-domains") + 1]
        for r in json.loads(Path(rp).read_text()):
            d = (r.get("service_domains") or r.get("custom_domains") or [None])[0]
            if d:
                entries.append(("%s / %s" % (r.get("project", "?"), r.get("service", "?")), "https://" + d, "railway"))
    # de-dupe by url
    seen, uniq = set(), []
    for e in entries:
        if e[1] not in seen:
            seen.add(e[1]); uniq.append(e)
    with ThreadPoolExecutor(8) as ex:
        rows = list(ex.map(audit, uniq))
    out = sys.argv[sys.argv.index("--json") + 1] if "--json" in sys.argv else None
    if out:
        Path(out).write_text(json.dumps(rows, indent=1))
        print("wrote", out)
    up = [r for r in rows if r["status"] and r["status"] < 400]
    down = [r for r in rows if not (r["status"] and r["status"] < 400)]
    print(f"{len(rows)} sites · {len(up)} up · {len(down)} down/blocked")
    def show(label, keys):
        hits = [(r["name"], r["group"], keys(r)) for r in rows if keys(r)]
        print(f"\n== {label}: {len(hits)}")
        for n, g, v in hits:
            print(f"  {n:34s} [{g:7s}] {v}")
    show("Google Fonts", lambda r: r["flags"]["google_fonts"])
    show("other 3rd-party fonts", lambda r: r["flags"]["third_party_fonts"])
    show("trackers / replay", lambda r: r["flags"]["trackers"])
    show("payments", lambda r: r["flags"]["payments"] + (["pay-wording"] if r["flags"]["pay_wording"] and r["flags"]["pay_link"] else []))
    show("external CDN", lambda r: r["flags"]["cdns"])
    show("email capture", lambda r: r["flags"]["email_capture"])
    show("age gate wording", lambda r: r["flags"]["age_gate"])
    show("DMCA wording", lambda r: r["flags"]["dmca"])
    show("other external hosts", lambda r: r["flags"]["external_other"][:5])
    print("\nDOWN/BLOCKED:")
    for r in down:
        print(f"  {r['name']:34s} [{r['group']:7s}] {r['status']} {r['url']}")


if __name__ == "__main__":
    main()
