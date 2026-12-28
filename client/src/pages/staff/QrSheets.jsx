import { useQuery } from '@tanstack/react-query'
import { Printer, QrCode } from 'lucide-react'
import { Notice } from '../../components/admin/Notice.jsx'
import '../../components/admin/qr-print.css'
import { departmentOptions, useDepartments } from '../../components/admin/useDepartments.js'
import { useUrlFilters } from '../../components/admin/useUrlFilters.js'
import { Button, ButtonLink, EmptyState, ErrorState, PageHeader, SelectField, SkeletonList } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { plural } from '../../lib/format.js'

const PER_SHEET = 8
const onlyThisLaptop = (url) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(url)

const sheetsOf = (items) => {
  const sheets = []
  for (let start = 0; start < items.length; start += PER_SHEET) sheets.push(items.slice(start, start + PER_SHEET))
  return sheets
}

export default function QrSheets() {
  const { filters, set } = useUrlFilters(['department'])
  const departments = useDepartments()
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['admin', 'qr', filters.department],
    queryFn: () => api('/admin/qr', { query: { department: filters.department } }),
  })
  const items = data?.items ?? []

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="QR sheets"
          actions={
            <Button icon={Printer} disabled={items.length === 0} onClick={() => window.print()}>
              Print labels
            </Button>
          }
        >
          Put a label at each place. Scanning it opens the report form with the place already filled in.
        </PageHeader>
        {data && onlyThisLaptop(data.publicUrl) ? (
          <Notice urgent className="mb-6" title="Phones cannot open these codes yet">
            They point to {data.publicUrl}, which works only on this laptop. Set PUBLIC_URL in the .env file to this laptop's address on the
            hotspot, for example http://192.168.1.20:5173. Then restart the server and print the labels.
          </Notice>
        ) : null}
        <SelectField
          className="mb-6 max-w-sm"
          label="Department"
          placeholder="All departments"
          options={departmentOptions(departments.data?.items)}
          value={filters.department}
          onChange={(event) => set({ department: event.target.value })}
        />
        {data ? <p className="mb-3 text-muted">{plural(items.length, 'label')}, 8 on each A4 sheet</p> : null}
      </div>

      {isPending ? (
        <SkeletonList rows={3} className="h-40" label="Loading QR codes" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : items.length === 0 ? (
        <EmptyState icon={QrCode} title="No places to print" action={<ButtonLink to="/manage/places">Add places</ButtonLink>}>
          Each active place gets one label. Add a place first.
        </EmptyState>
      ) : (
        <div>
          {sheetsOf(items).map((sheet) => (
            <ul key={sheet[0].location.id} className="qr-sheet mb-4 grid gap-4 sm:grid-cols-2 print:mb-0">
              {sheet.map((item) => (
                <Label key={item.location.id} item={item} />
              ))}
            </ul>
          ))}
        </div>
      )}
    </>
  )
}

function Label({ item }) {
  const { location, department, url, image } = item
  return (
    <li className="qr-label flex items-center gap-4 rounded-lg p-4">
      <img src={image} alt={`QR code for ${location.label}`} title={url} className="size-32 shrink-0 print:size-[42mm]" />
      <div className="min-w-0">
        <p className="text-lg font-bold">Report a problem here</p>
        <p className="mt-1 font-semibold break-words">{location.name}</p>
        <p className="break-words">
          {location.block}, {location.floor}
        </p>
        <p className="mt-2 text-sm">Scan with your phone camera</p>
        <p className="text-sm font-semibold">GreenCampus{department && !department.isCommonArea ? `, ${department.code}` : ''}</p>
      </div>
    </li>
  )
}
