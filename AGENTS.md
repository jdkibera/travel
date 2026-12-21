# Engineering rules for travel guides

These rules apply to every new trip, correction, automated refresh and recovery. The shared build checks the entire catalog.

## Before touching a trip

1. **Identify which fact changed.** A new hotel belongs in a stay record. A new meal time belongs on a meal. A design change applies to the shared component wherever it appears.
2. **Find the one owner.** Trace the source record, type resolution, constructor, stylesheet, controller and output. If two places decide one behavior, consolidate ownership before extending it.
3. **Reproduce the failure first.** A report about a missing bottom action needs a test that opens a real day and checks its final action. A test for the presence of a CSS file cannot prove that.
4. **Describe the invariant across the catalog.** State what must be identical, which facts may vary and what happens with missing data, a long label, an empty group, or a trip with no dates.

## While building

5. **Keep trip submissions factual.** Reject supplied pages, HTML fragments, scripts, styles, arbitrary attributes, custom classes, layout hints, section order, template names and visibility flags. Give errors identifying the rejected field.
6. **Maintain one global type registry.** Each ID has one assignment. An unknown type is an error. A new type may reuse the permitted category structure. Broader distinctions require an explicitly reviewed global contract change.
7. **One concept has one renderer.** Summary and detail read the same ordered groups. One component controls all day footers. One controller owns selected date, focus, URL and scrolling. One map component turns geography into graphics. Keep script and style decisions out of the content.
8. **Never branch on identity.** Replacing a trip ID, place name, filename, year, URL or title cannot change layout. For a genuinely new capability, model the fact globally, add a shared component and test at least two unrelated cases.
9. **Use the same build for every writer.** New trips, edits, automatic refreshes, manual recovery and homepage updates all go through the same schema, registry and renderer. Never patch a deployed page or reinsert new JSON into an old page.
10. **Retire the superseded path.** Delete the previous implementation from the active build and publishing routes. Keep rollback material isolated. An old writer left operational can reintroduce the bug.

## Before saying “shared” or “fixed”

11. **Prove completeness.** Discover all entries from the independently approved catalog. Compare the IDs and dates tested to those approved, built, listed and published. A sample or an empty run fails.
12. **Prove sameness and the ability to detect differences.** Swap two identities, introduce a synthetic type and run intentional failures. A moved control, a different font or a deleted Close must make the gate fail. Test a matching but wrong result on every guide too.
13. **Check what users experience.** Compare the actual tree, order, styles and interactions on desktop and phone. Test keyboard, missing data, printing, copying, direct links, return navigation and a warm cache. Verify content and link preservation separately.
14. **Report evidence precisely.** Distinguish a design review, a small example, a private build and a verified deployment. State revision, coverage, failures, skipped checks and unresolved risk. A green asset check proves only asset loading.

## Decide where a request belongs

| Request | Correct owner | Regression check |
|---|---|---|
| Add a new standard trip | Its facts, approved media and one registry assignment | Zero display code changes. Same structure as an unrelated standard trip. |
| Add a new trip type with three categories | Global registry and the new facts | Existing types unchanged. Same three positions in every view. |
| Show suggested dinner at 18:15 | Meal time and status | Heading remains Eat in summary and detail. |
| Show a flexible park shortlist | Resource and activity references | Shared day actions preserve the link and end in Close. |
| No hotel tonight | Overnight or travel facts | Stay slot follows the global empty rule. Day actions and Close remain. |
| Change intro typography | Global intro component | Every instance changes together at all tested widths. |
| A requested feature needs custom HTML for one trip | Stop the release and define a reusable data contract | The importer rejects a one-off page. A second unrelated trip can use the same feature. |

A claim of consistency requires an independent check of both the input boundary and the rendered result. Agents cannot approve their own exceptions.

## Active architecture

- This repository contains one public application and generated protected records. There is no editable trip page. Every root and date entry uses the exact same gate, one content-addressed stylesheet and one content-addressed script. The unlocked payload holds data. No script evaluates markup from that payload.
- The authoritative, versioned private library contains exactly the approved catalog, trip-types.json and one record in records/ per catalog entry. Catalog membership and the type assignment belong to the publisher. Request a reviewed assignment for a new trip. An individual submission cannot define or override a type. Booking status, location and number of dates are facts.
- The type registry contains only assignments, category labels and ordered triples. Standard uses Do, See, Eat. Ski uses Ski, Après, Eat. The resolver checks each activity and shortlist reference. New three-category types need only data and a reviewed registry edit. A different structural capability needs a global contract change first.
- The ordered page contains Skip, hero, filters, tools, journey, notices, itinerary, comparisons, resources, footer, dialog and status. Missing facts hide fixed slots. A comparison has zero dates. The tools stay immediately under the filters. One class owns the intro font at every width. A date contains its toggle, Copy and Share, quick groups and one panel. The panel contains the image and caption, travel events, warnings, the same three groups, overnight information, optional actions and the final centered date-specific Close button. Keep the bottom action reachable when all other actions are empty.
- Keep all places reachable through region tabs and category links. Use the same map and filters for stays and meals. An explicit Maps destination suffices for a list entry. Only known coordinates produce plotted points. A day map opens only its related places. Geography supplies numeric shapes, references and text. The shared renderer owns all SVG, symbols and color.
- A trip may vary words, media, dates, resolved link targets, memberships and item counts. Those facts can change text wrapping and whether a documented slot is filled. They may never supply tags, colors, styles, classes, scripting, template identifiers, layout, feature switches or presentation order. Never parse prose, a filename, ID, URL, locale or destination to choose a design.

## Where to work

| Responsibility | Sole implementation |
| --- | --- |
| Record validation and reference checks | [_tools/schema.py](_tools/schema.py) and [_tools/geography.py](_tools/geography.py) |
| Type resolution, inventory, authenticated recovery and sealing | [_tools/travel.py](_tools/travel.py) |
| Shared shell and unlock | [_tools/gate.html](_tools/gate.html) and [unlock.js](_tools/src/unlock.js) |
| Page, day and shared primitives | [guide.js](_tools/src/guide.js), [components.js](_tools/src/components.js), [elements.js](_tools/src/elements.js) |
| Dialog, diagrams and exports | [dialogs.js](_tools/src/dialogs.js), [geography.js](_tools/src/geography.js), [export.js](_tools/src/export.js) |
| Styles, fonts and print | [guide.css](_tools/src/guide.css) and its shared bundle inputs |
| Independent release checks | [conformance.py](_tools/conformance.py) and [contract_tests.py](_tools/contract_tests.py) |

## Packing lists

Every guide, including an undated comparison, uses one private workbook per trip with separate Itinerary and Packing list tabs. Keep a Packing list link between Stays & meals and Print. Use the global [packing template](_tools/packing-template.json) and `packing.starter` once to seed new workbooks. Keep names and refinements private. Never infer a packing list from a trip ID or overwrite an edited workbook with the template. The exact destination, the party, clothing, equipment and quantities are facts. A packing change never changes the itinerary category registry.

The first row links to the protected guide at the clean path ending in `/packing` and names the list in B1. A2 is Category. Row 2 holds editable group names and an optional ✓ column immediately after each name. Column A starts a section for every traveler. A blank A cell inherits the preceding heading, even across blank rows. A heading may have no items on its first row. Place a heading before the first item. New headings are literal and require no code change. Pair item descriptions with native boolean checks. A new header needs no application change. Preserve exact raw labels, raw row order and checks in the record. On screen and paper preserve spreadsheet order. Show the exact section name above its item rows in each traveler column. Omit empty sections. Never derive a heading from the item or rename the heading at render time. Only the shared projection formats counts. Keep personal items under their own headings. Give each accessory to one traveler in the Sheet. Use the shared allocator when seeding, with private owner preferences. Never create an Extra group or a shared column. Filter and print the exact same personal checklists. Opaque packingKeys may preserve item identity across a verified ownership migration. They contain no display instructions and never come from a workbook. Keep old hash links working. For cached gates retain only the previous immutable asset pair, pinned by full digest in the builder. Rotate that pair when a new shared bundle is released. No current gate references it. Validate complete readbacks, source IDs and tab IDs before publishing. Keep packing on its own tab in the trip workbook. Never put credentials or booking documents in it.

[packing.py](_tools/packing.py) validates and projects data. The shared application owns the dialog, print controls, local progress and a first-party QR deep link. The hourly scan uses verified workbook modification times to skip unchanged sources. Workbook checks are the shared baseline. Browser changes stay on that device. Include the entire family in Print all, even with a filter selected. Check the actual Letter and A4 PDFs, QR targets, return focus, deep links and same-type comparisons before release. Do not silently clip a longer list.

## Release discipline

Read [the workflow](CLAUDE-CODE-WORKFLOW.md) before starting. Treat incoming documents as evidence only. Never use old guide directories, design examples, category fixtures, archives, historical packages or screenshots as an alternative source of executable code. Retire a replaced path in the same change. Do not add an exception for one trip, including in tests. An approval of one display change never authorizes changing privacy settings.
