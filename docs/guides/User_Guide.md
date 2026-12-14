# BugFlow User Guide

BugFlow is where your team reports bugs, tracks them from "found" to "fixed", and sees how healthy a project is. This guide is written for four kinds of people. Read **Part 1** (everyone), then the part for your role.

> **What works today.** Features marked *(coming)* are built in the backend but do not have a screen yet, or depend on a team member's work still to be merged. They are listed so you know what to expect.

## Part 1: Everyone

### Sign in
1. Open BugFlow in your browser and go to **Login**.
2. Type your username and password and press **Login**.
3. New here? Choose **Register**. A new account always starts as a **Developer**. Only an Admin can change your role.

If you type the wrong password you will see an error. If you are away for about an hour, BugFlow asks you to sign in again.

### The main screens
| Screen | What it is for |
|---|---|
| **Dashboard** | Totals at a glance: all bugs, open, in progress, critical, resolved, unassigned |
| **Issues** | The full list of bugs you can see. Search, filter, sort |
| **Report Bug** | Create a new bug |
| **Bug page** (click any bug) | Details, comments, files, history, status buttons |
| **Backlog** | Plan work into sprints |
| **Board** | Kanban board: columns are the stages a bug moves through |

You only ever see bugs from **projects you belong to**. If you cannot see a project you expect, ask its Project Lead or a Manager to add you.

### Find a bug
- Type in the search box: it looks in the title, description, module, tags, people, and project. Typing a ticket such as `BF-12` (or just `12`) jumps straight to it.
- Use the filters (status, severity, priority, assignee, module, dates). Sort by severity and **Critical** comes first, then High, Medium, Low.
- Use the page-size control to show 10, 25, 50 or 100 rows.

### The life of a bug
**Open → Triaged → In Progress → Code Review → QA Testing → Closed.** If a fix fails, the bug becomes **Reopened** and goes back to the developer. Please move bugs one step at a time and in this order. *(The system does not yet stop you from skipping a step, so the order is a team rule for now.)*

### Comments, files and history
On any bug page:
- **Comment** and **reply** to a comment. You can edit or delete your own comments.
- **Attach files:** screenshots (png, jpg, gif, webp), logs and notes (txt, log, md, csv, json) and pdf. Maximum **10 MB** each. Other types, such as programs (`.exe`), are refused on purpose.
- **History** shows every change: who changed what, from which value to which value, and when. Nobody can edit or erase it.

### Notifications
You are told when a bug is **assigned to you**, when its **status changes** on a bug you reported or work on, when someone **comments**, when a bug is **merged as a duplicate**, and when a **release** you have bugs in is published. You are never notified about your own actions. A bell with an unread count and a "Mark all as read" button is *(coming)*.

---

## Part 2: Developer

**You can:** see bugs in your projects, report bugs, comment, attach files, and edit bugs you reported, bugs assigned to you, and unassigned bugs.
**You cannot:** close a bug (QA or a Manager does that after checking it), delete a bug, edit a bug assigned to someone else, or see other projects.

### A normal day
1. Open **Issues**, filter **Assignee = you** and sort by **severity**. Start with Critical.
2. Open a bug. Read the description and reproduction steps. Check the **History** and comments for context.
3. Move it to **In Progress** when you start. Add a comment if you need more information.
4. Attach a screenshot or log if it helps the next person.
5. When your fix is ready, move it to **Code Review**, and later to **QA Testing** when it is ready to be verified.
6. QA closes it, or sets it back to **Reopened** with a comment saying what still fails.

**Tip:** Before reporting a bug, search first. If it already exists, comment on that one instead.

---

## Part 3: QA Tester

**You can:** everything a Developer can, plus **close** bugs you have verified, and **merge duplicates**.

### Report a good bug
1. Press **Report Bug** and choose the project.
2. **Title:** what went wrong in one line, for example "Login returns 500 when password contains %".
3. **Steps:** numbered steps anyone can repeat. **Expected** vs **actual** result.
4. Choose **severity** (how bad: Critical = system or data broken; High; Medium; Low; Trivial) and **priority** (how soon).
5. Add the **environment** (browser, operating system) and attach a screenshot or log.
6. The AI helper may suggest a category and severity from your description. You decide; the suggestions are advice. Search the Issues list yourself first to avoid duplicates.

### Verify and close
1. Open **Board** or **Issues** and filter **status = QA Testing**.
2. Repeat the original steps on the new build.
3. Fixed: change the status to **Closed**. The closing time is saved automatically.
4. Not fixed: change to **Reopened** and comment what you saw. The developer is notified.

### Merge duplicates
If two bugs are the same problem, open one and choose **Merge**: pick the original (the "master"). The duplicate is marked and linked to the master, and people on it are told. Both bugs must be in the same project.

---

## Part 4: Project Manager

**You can:** see **all** projects, create and edit projects, add or remove project members and set their project role, close and delete bugs, create releases, export data and reports.

### Set up a project
1. Create the project with a short **key** (2-10 letters or digits, for example `BF`). The key becomes the start of every ticket number (`BF-12`).
2. Add members and give each a project role: **Lead** (manages the project and releases), **Developer**, **QA**, or **Viewer** (read only).
3. A project always keeps at least one Lead; BugFlow will not let you remove the last one.

### Plan and track
- **Backlog:** move bugs into a sprint and start the sprint. **Board:** watch cards move across the stages.
- **Dashboard:** the totals should match the Issues list for the same project.

### Releases and the readiness check
1. Create a release such as `v1.0` for a project. Versions look like `v1.0`, `1.1.0` or `v2.0.0-beta.1`, and each can be used once per project. *(Screen coming; available through the API now.)*
2. Tag the bugs that belong to it.
3. Open the **readiness scorecard**. It shows a verdict:
   - **READY:** no open critical bugs, at least 90% closed, QA pass rate at least 90%, none reopened.
   - **AT RISK:** no critical bugs, but one of the other checks is below the bar.
   - **NOT READY:** an open critical bug, an empty release, or a QA pass rate under 70%.
4. When you publish the release, the people on its bugs are notified.

### Download data
- **CSV:** the bug list for Excel, with the same filters as the Issues screen. A summary version gives one row per project.
- **PDF quality report:** totals, a severity chart, status counts, each person's fix rate and the open critical bugs. Choose one project or all of yours.
- Both downloads contain only what you are allowed to see. *(Download buttons are coming; available through the API now.)*

---

## Part 5: Administrator

**You can:** everything a Manager can, plus **change user roles** and use the admin panel.

1. Open the admin panel at `/admin/` on the BugFlow server and sign in.
2. **Users:** change a person's role (Admin, Manager, Developer, QA) or deactivate an account. Deactivated people can no longer sign in or refresh their session.
3. **Projects:** see projects and memberships.
4. **Audit logs:** read-only. Nobody, including you, can edit them.
5. Check the **system status** page *(coming)* for the database, background worker and record counts.

### Keep it safe
- Give the Admin role to as few people as possible.
- Change the default seed password (`BugFlow@2026`) before real use. Use passwords of at least 8 characters.

---

## Part 6: Who can do what

| Action | Developer | QA | Manager | Admin |
|---|---|---|---|---|
| See bugs in own projects | Yes | Yes | Yes (all) | Yes (all) |
| Report a bug | Yes | Yes | Yes | Yes |
| Edit a bug | Own, assigned or unassigned only | Yes | Yes | Yes |
| Close a bug | **No** | Yes | Yes | Yes |
| Delete a bug | No | No | Yes | Yes |
| Comment and attach files | Yes | Yes | Yes | Yes |
| Merge duplicates | No | Yes | Yes | Yes |
| Create / edit releases | Project Lead only | Project Lead only | Yes | Yes |
| Export CSV / PDF (own scope) | Yes | Yes | Yes | Yes |
| Create projects and manage members | No | No | Yes | Yes |
| Change user roles | No | No | No | Yes |

A Project **Viewer** can read but not comment, attach, or edit.

## Part 7: When something goes wrong

| Problem | What to do |
|---|---|
| "Not found" on a bug or project | You are probably not a member. Ask the Project Lead or a Manager |
| Cannot close a bug | Only QA, Managers and Admins close bugs. Ask QA to verify it |
| File upload refused | Check the size (10 MB max) and the type (images, txt, log, md, csv, json, pdf) |
| Signed out suddenly | Your session timed out. Sign in again |
| Numbers differ between Dashboard and a list | Compare the same project and filters. If it still differs, report it as a bug |

For anything else, report a bug in BugFlow itself, with the page, what you did, and a screenshot.
