# BugFlow - Milestone 2 QA Test Plan (addendum to the M1 plan)

Same approach, environment and defect handling as `M1_QA_Test_Plan.md`. Each test name carries its plan ID.

| Area | IDs | Tests file |
|---|---|---|
| Comments | CMT-xx | `apps/collab/tests/test_m2_comments_attachments.py` |
| Attachments | ATT-xx | `apps/collab/tests/test_m2_comments_attachments.py` |
| Audit trail | AUD-xx | `apps/collab/tests/test_m2_audit_merge.py` |
| Duplicate merge | MRG-xx | `apps/collab/tests/test_m2_audit_merge.py` |
| Notifications | NOT-xx | `apps/collab/tests/test_m2_notifications_releases.py` |
| Releases | REL-xx | `apps/collab/tests/test_m2_notifications_releases.py` |

**Entry:** migration `collab/0003` applies, `manage.py check` clean.
**Exit:** all tests pass (regression >= 95%), no open Critical/High defect, findings in `M2_QA_Report.md` assigned to owners.

**Manual checks once the frontend calls these APIs**
- [ ] Add, reply to, edit and delete a comment; the unread bell increments for the assignee
- [ ] Upload a 10 MB+ file and a `.exe`: both rejected with a readable message
- [ ] Download an attachment: saved as a file, not rendered in the browser
- [ ] Change status and assignee: History tab shows who, what, old and new
- [ ] Merge two bugs: duplicate is marked and links to the master
- [ ] Create release v1.0, tag bugs, watch progress; publish and see the notification
