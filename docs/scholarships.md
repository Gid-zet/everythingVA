# Scholarships

Find, track and apply for scholarships. Modelled on the best tools in the space:

| Idea | Borrowed from |
| --- | --- |
| Profile-based match score; one essay reused across many scholarships | Going Merry |
| Filters that combine (level, funding, country, deadline, match, eligibility) | Bold.org |
| Deadlines checked and expired offers removed automatically | ScholarScope |
| Deadline tracking and a requirements checklist | ScholarTrack |
| AI essay drafting from the applicant's own background | ScholarLens (MIT) |

## Discover
Set **My profile**: level, fields, where you'd like to study, nationality, where you live, your background (CV upload works), and "fully funded only". Every day Discover:

1. Reads the RSS feeds of established aggregators whose robots.txt allows it: Scholars4Dev, Opportunity Desk, Opportunities for Africans. With `TAVILY_API_KEY` (or Serper / Brave) it also searches trusted scholarship sites and official programmes (Chevening, Mastercard Foundation, DAAD, Commonwealth, Fulbright, …).
2. Skips roundup posts ("Top 10 scholarships in…") and items that don't match your level, fields or countries.
3. Reads each remaining scholarship page (robots.txt respected) and has AI extract the provider, amount, funding, levels, fields, host countries, who can apply, deadline, requirements and essay questions, and judge eligibility and fit for you.
4. Drops expired offers (and partial funding if you asked for full only); keeps rolling deadlines.

Strong matches (70%+, not ineligible) trigger a push notification. You can also run it by hand 3 times a day. Unsaved finds are removed after 60 days or once their deadline passes. ScholarshipPortal and FindAMasters block automated access, so they aren't used.

## Applying
- Pipeline: Saved → Preparing → Applied → Shortlisted → Awarded (plus Not selected / Withdrawn), drag and drop.
- Each scholarship: deadline countdown, "Add to Tasks (a week before)", requirements checklist with progress, notes, re-check fit after editing your profile.
- Essays: personal statement, motivation letter, essay answer or recommendation request, written only from your background (gaps marked `[add: …]`), or adapted from any essay in your library. Edit, copy, download (.md) or print to PDF.
- Deadline reminders: a push 7 days before the deadline for anything Saved or Preparing.

The daily run rides on the reminders cron (`/api/cron/reminders`), once per user every 20 hours.

## Data
Tables `ScholarshipProfile`, `Scholarship`, `ScholarshipEssay`, `ScholarshipActivity` (migration `20261207000000_scholarships`). Router: `src/server/api/routers/scholarships.ts`.
