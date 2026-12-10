import type { ReactNode } from "react";


interface PageHeaderProps {
    title: string;
    subtitle?: string;
    actions?: ReactNode;
}


export default function PageHeader({
    title,
    subtitle,
    actions
}: PageHeaderProps) {

    return (

        <header className="flex flex-wrap items-center justify-between gap-4">

            <div className="space-y-1">

                <h1 className="text-3xl font-bold tracking-tight md:text-4xl">

                    {title}

                </h1>

                {subtitle && (

                    <p className="text-sm text-text-secondary">

                        {subtitle}

                    </p>

                )}

            </div>


            {actions && (

                <div className="flex flex-wrap items-center gap-2">

                    {actions}

                </div>

            )}

        </header>

    );

}