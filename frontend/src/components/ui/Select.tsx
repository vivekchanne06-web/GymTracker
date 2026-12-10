import { useId } from "react";
import type { ComponentPropsWithoutRef } from "react";


interface SelectProps extends ComponentPropsWithoutRef<"select"> {
    label?: string;
}


export default function Select({
    label,
    children,
    className = "",
    id,
    ...props
}: SelectProps) {

    const generatedId = useId();

    const selectId = id ?? generatedId;


    return (

        <div className="space-y-1.5">

            {label && (

                <label
                    htmlFor={selectId}
                    className="text-sm font-medium text-text-secondary"
                >

                    {label}

                </label>

            )}


            <select
                {...props}
                id={selectId}
                className={`
                    min-h-11 w-full
                    rounded-input border border-border
                    bg-background px-4 py-3
                    text-text-primary
                    outline-none transition-colors
                    focus:border-primary
                    disabled:opacity-50
                    ${className}
                `}
            >

                {children}

            </select>

        </div>

    );

}