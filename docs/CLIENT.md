# Client guide

React 19, React Router (`react-router`), TanStack Query, Tailwind 4, lucide-react icons, Recharts for charts. Data shapes are in `docs/API.md`.

## Shared parts, import from `components/ui/index.js`

| Part | Props |
| --- | --- |
| `Button` | `variant` primary, secondary, quiet, danger; `busy`, `icon`, `type` (default "button") |
| `ButtonLink` | Same look for a link, `to` |
| `IconButton` | `icon`, `label` (required) |
| `TextField`, `PasswordField`, `TextAreaField` | `label`, `hint`, `error`, `optional`, then normal input props |
| `SelectField` | Also `options: [{ value, label }]` or groups `[{ label, options }]`, `placeholder` |
| `ChoiceField` | `legend, name, options: [{ value, label, hint, icon }], value, onChange(value), error, columns` |
| `FormError` | One message above the submit button |
| `PhotoInput` | `label, hint, value: File[], onChange(files), max, error, camera: "environment"\|"user"`. Shrinks big photos before upload |
| `Dialog`, `ConfirmDialog` | `open, onClose, title`; confirm adds `confirmLabel, onConfirm (async), danger` |
| `useToast()` | `toast('Report sent')`, `toast.error(message)` |
| `StatusBadge`, `SeverityBadge`, `OverdueBadge`, `VerifiedTick`, `SampleTag`, `CategoryLabel` | `status`, `severity`, none, none, none, `category, short` |
| `Skeleton`, `SkeletonList`, `EmptyState`, `ErrorState` | `className`; `rows, className, label`; `icon, title, children, action`; `error, onRetry, title` |
| `PageHeader` | `title, children (intro), actions`. Sets the tab title. One per page |
| `Panel`, `Pagination`, `Avatar`, `StarRating`, `StarInput` | see `Misc.jsx` |

Also `components/Popover.jsx`, `lib/api.js` (`api`, `toFormData`, `ApiError` with `.fields`), `lib/auth.jsx` (`useAuth`, `homeFor`, `safeNext`), `lib/constants.js`, `lib/format.js`, `lib/useTitle.js`.

## Parts shared between screens

| File | Interface |
| --- | --- |
| `components/issues/IssueCard.jsx` | `<IssueCard issue action? />` a row that links to `/issues/:id`; `action` sits beside the link, not inside it |
| `components/issues/IssueTimeline.jsx` | `<IssueTimeline history />` |
| `components/issues/BeforeAfter.jsx` | `<BeforeAfter before after />` draggable and keyboard-operable |
| `components/issues/IssuePhotos.jsx` | `<IssuePhotos photos alt />` tap to enlarge |
| `components/issues/IssueFilters.jsx` | `<IssueFilters state showDepartment? />` where `state` comes from the hook below |
| `components/issues/useIssueFilters.js` | `const state = useIssueFilters()` returns `{ filters, query, set(patch), clear(), activeCount, page, setPage(n) }`. Filters live in the URL. `query` is ready for `api('/issues', { query })`. Changing a filter returns to page 1. Keeps unrelated URL values such as `issue` |
| `components/CampusMap.jsx` | `<CampusMap blocks loading? hrefFor? />` `blocks` from `/public/map`; `hrefFor(block)` returns a path, or leave it out for a map that is not clickable |
| `components/dashboard/DashboardView.jsx` | `<DashboardView listPath />` charts link to `listPath` with filters, for example `/issues?category=water` |
| `config/campusMap.js` | Block positions. Easy to edit |
| `data/tips.js` | `TIPS: [{ id, topic: "water"\|"electricity"\|"waste"\|"pollution", sdg, title, detail }]` and `tipForCategory(category)` |

## Query keys

`['me']`, `['options']`, `['map']`, `['locations']`, `['issues', ...]`, `['issue', id]`, `['dashboard']`, `['leaderboard']`, `['insights']`, `['approvals', ...]`, `['admin', name, ...]`, `['notifications']`. Live updates refresh by the first part. After your own change, call `queryClient.invalidateQueries` for what it affects.

## Writing screens

- Forms: keep values after an error, show `error.fields[name]` beside each field and `error.message` in `FormError`, move focus to the first field with an error, `noValidate` on the form.
- Loading uses skeletons shaped like the content. Errors use `ErrorState` with `onRetry={refetch}`. Empty states say what to do next.
- Never write a hex colour. Use tokens such as `bg-surface`, `text-muted`, `border-line`, `text-brand`, `bg-leaf`.
- Group with space and hairlines first, `Panel` second. No shadows except on floating layers.
- Check 375 px and 1280 px, light and dark.
