'use client'
import useThreads from '@/app/mail/use-threads'
import { cn } from '@/lib/utils'
import React from 'react'

const TopAccountSwitcher = () => {
    const { accounts } = useThreads()
    return (
        <div className='px-4 py-2 flex items-center gap-2'>
            {accounts?.map((account, index) => {
                return <div key={index} className='flex items-center gap-2'>
                    <span>{account.emailAddress}</span>
                    <Keyboard keys={['⌘', (index + 1).toString()]} />
                </div>
            })}
        </div>
    )
}

const Keyboard = ({ keys }: { keys: string[] }) => {
    return <kbd
        className={cn(
            "grid transform-gpu select-none place-content-center text-nowrap rounded-lg px-3 py-1 font-medium text-sm tracking-tighter transition-all duration-100",
            "bg-linear-to-b from-neutral-200 to-neutral-200/50 text-neutral-800 dark:from-neutral-950 dark:to-neutral-950/65 dark:text-neutral-300",
            "shadow-[0_1.5px_0.5px_1.5px_rgba(0,0,0,0.1),0_0_0.5px_1px_rgba(0,0,0,0.25),inset_0_1px_0.5px_0.5px_rgba(255,255,255,0.4),inset_0_1px_1px_1px_rgba(255,255,255,0.8)]",
            "dark:shadow-[0_1.5px_0.5px_2.5px_rgba(0,0,0,0.4),0_0_0.5px_1px_rgba(0,0,0,1),inset_0_2px_1px_1px_rgba(0,0,0,0.25),inset_0_1px_1px_1px_rgba(255,255,255,0.2)]",
            "dark:hover:shadow-[0_0_0_0_rgba(0,0,0,0),0_0_0.5px_1px_rgba(0,0,0,1),inset_0_2px_1px_1px_rgba(0,0,0,0.25),inset_0_1px_1px_0_rgba(255,255,255,0.15)]",
            "hover:shadow-[0_0_0_0_rgba(0,0,0,0),0_0_0.5px_1px_rgba(0,0,0,0.25),inset_0_1px_0.5px_0.5px_rgba(255,255,255,0.4),inset_0_1px_1px_1px_rgba(255,255,255,0.8)]",
            "active:shadow-[0_0_0_0_rgba(0,0,0,0),0_0_1px_1px_rgba(0,0,0,0.15),inset_0_1px_0.5px_0.5px_rgba(0,0,0,0.3),inset_0_1.5px_1.5px_1.5px_rgba(255,255,255,0.6)]",
            "dark:active:shadow-[0_0_0_0_rgba(0,0,0,0),0_0_1px_1px_rgba(0,0,0,1),inset_0_2px_2px_1px_rgba(0,0,0,1),inset_0_2px_2px_0_rgba(255,255,255,0.1)]",
        )}
    >
        {keys.map((key, index) => (
            <React.Fragment key={index}>
                {key}
                {index < keys.length - 1 && ' + '}
            </React.Fragment>
        ))}
    </kbd>
}

export default TopAccountSwitcher