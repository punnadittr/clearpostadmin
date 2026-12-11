'use client'

import { Loader2 } from 'lucide-react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'

export function SubmitButton() {
    const { pending } = useFormStatus()

    return (
        <Button
            className="flex h-11 w-full items-center justify-center rounded-xl bg-[#0f172a] font-semibold text-white shadow-sm transition-all hover:bg-[#1e293b]"
            type="submit"
            disabled={pending}
        >
            {pending ? (
                <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Signing in...
                </>
            ) : (
                'Sign in'
            )}
        </Button>
    )
}
