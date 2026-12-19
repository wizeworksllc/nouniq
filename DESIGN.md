# Workspace design

Use the owner’s workflow operations dashboard as the reference for Home and the shared application frame. The other mockups guide the role-specific work areas. The shared workspace has a slate navigation rail, an ivory working surface and a teal selection state. Use ochre for time and attention and aubergine for approvals and process. SilicaUI supplies interactive controls. The official SVGs and icons live in `images/NounIQ-Brand-Assets`. Use the transparent ivory horizontal lockup on the slate rail and dark account screen, and the full-color horizontal lockup on the light account screen. The campus illustration comes from the supplied Home reference.

The requester home centers service search, actionable service cards and request history. Home pairs request activity with the member’s assignments or recent executions. Quick Actions opens service discovery and workflow authoring. Active Workflows lists published definitions and run totals. My work keeps the filtered assignment queue beside the selected task. Manager insights shows workload, volume and decisions. The builder places its step library, ordered canvas and editable inspector side by side when space allows.

Use the same actions on narrow screens in reading order. Preserve keyboard selection, accessible data equivalents for charts, visible focus, and both color schemes. Display live counts and distinguish an empty period from a loading or unavailable result.

## Workspace components

Use the installed SilicaUI React components for controls, disclosures, forms, alerts, tables, cards and the application shell. Use equivalent SilicaUI classes on semantic account HTML. Register newly used components and their generated classes in `src/silica.css`. Reuse its spacing, surface and control tokens. Keep workflow geometry, charts and responsive composition in the workspace stylesheets.

Use `Collection` for a searchable directory. It composes SilicaUI SearchInput, NativeSelect, ToggleGroup, Table, Card and Button. Supply the record name, supporting detail, secondary value and actions once. Keep the page action by the heading, filters by the view switch and record actions at the end of a row or card. Keep secondary configuration separate from the results. Use `ReportData` for read-only comparisons and reporting. On narrow screens check that field labels survive stacking.

The display preference is per browser, signed-in account, workspace, role and page. Only the layout choice is persisted. Both presentations must use the same data, permissions and controls. Retain the current filter, selection and pagination when switching. Dashboard shortcuts, workflow maps and charts keep their specialized layouts.

## Responsive task navigation

Keep one workspace shell for every role. At 46.25rem and below, the SilicaUI menu button reveals the same permitted destinations. Escape returns focus to the menu button. Keep global search and the labeled New Request action available in the closed state. Status badges stack with long descriptions.

New Request starts with a choice of type. Keep service discovery, equipment, location, record searches and general intake in that flow. Preserve the original answers and files in a draft when switching to a service. Provider Home and My work share the personal and team queues. At 62rem and below, show either the queue or task detail and keep the active filter when returning.

Operations starts with approvals. Reports starts with analytics. Use the same SilicaUI selector to reach a specific queue or report, with shortcut buttons on wider screens. Respect the section stored in a link when reloading. Administration groups settings by task. Portal setup shares one form across sections, including validation and saving.

At 62rem and below, the workflow editor opens with ordered steps and switches between the step list, library and inspector. On phones keep Save visible and place secondary actions under Workflow tools. Preserve keyboard and pointer control of the step map.
