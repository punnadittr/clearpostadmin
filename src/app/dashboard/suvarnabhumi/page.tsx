import { redirect } from 'next/navigation'
import { parseRequestFilters } from '@/lib/suvarnabhumi'
import { unifiedCasesUrl } from '@/lib/unified-cases'

export const dynamic = 'force-dynamic'

export default async function SuvarnabhumiPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
    const { search, page } = parseRequestFilters(await searchParams)
    redirect(unifiedCasesUrl({ form: 'suvarnabhumi', search, page }))
}
