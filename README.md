# Job Autofill

A personal Chrome extension that reads your resume and fills job applications. It never submits anything: you review each page and click Next / Submit yourself.

## Install (2 minutes)
1. Unzip this folder somewhere permanent (e.g. `Documents\krish-autofill`). Don't delete it later, Chrome runs it from there.
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the unzipped folder.
5. The Settings page opens. Drop your **Base Resume** on it, fill the questions a resume can't answer (work authorization, sponsorship, address), and click **Save**.
6. Optional: pin the extension (puzzle icon → pin) so you can show or hide the panel with one click.

## Using it
- Open any application page. The panel appears on the right with your Base Resume selected.
- Need a different resume for this job? Drag the PDF or .docx from File Explorer onto the panel. That resume is used for this application only; "Make this my Base" swaps your default.
- Click **Autofill this page**. Green outlines show what was filled, orange outlines show required fields it couldn't answer, and the panel lists them under "Still needs you".
- On Workday, run Autofill on each page (My Information, My Experience, Application Questions…).
- Shortcut: **Alt+Shift+F** opens the panel and autofills.

## What it fills
- **From the resume:** name, email, phone, LinkedIn, GitHub, location, each job (title, company, location, from/to dates, bullets into the description), each school (degree, field of study, GPA, years), skills, and the resume file itself.
- **From Settings:** address, work authorization, sponsorship, 18+, relocation, salary, start date, how you heard, voluntary EEO answers, plus your saved answers for repeat questions.
- **Workday My Experience:** clicks Add / Add Another for every job, school and website, then fills each one.

## Resume layout it expects
It reads resumes laid out like this best:
- Section headings like `PROFESSIONAL EXPERIENCE`, `EDUCATION`, `SKILLS`
- Job lines: `Title | Company | City, ST` with the dates on the right (`February 2022 - July 2024`)
- School lines: `School | City, ST` with dates on the right, then `Degree | Field | G.P.A: 3.67`
- Skills as `Category: skill, skill (sub-skill, sub-skill)`

If yours is laid out differently, open Settings or click "Check what it read" in the panel to confirm the parse before you autofill.

## Files
- `parse-core.js` – the resume reading rules
- `filler.js` – general form filling (any site)
- `workday.js` – Workday's repeating sections
- `panel.*` – the side panel; `host.js` puts it on the page
- `options.*` – Settings page
- `lib/` – pdf.js and mammoth (reading PDF and Word files)
