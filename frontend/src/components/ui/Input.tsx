import { useId } from "react";
import type { ComponentPropsWithoutRef } from "react";


interface InputProps extends ComponentPropsWithoutRef<"input"> {
    label?: string;
    error?: string;
}


export default function Input({
    label,
    error,
    className = "",
    id,
    ...props
}: InputProps) {

    const generatedId = useId();

    const inputId = id ?? generatedId;

    const errorId = `${inputId}-error`;


    return (

        <div className="space-y-1.5">

            {label && (

                <label
                    htmlFor={inputId}
                    className="text-sm font-medium text-text-secondary"
                >

                    {label}

                </label>

            )}


            <input
                {...props}
                id={inputId}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? errorId : props["aria-describedby"]}
                className={`
                    min-h-11 w-full
                    rounded-input border
                    bg-background px-4 py-3
                    text-text-primary
                    placeholder:text-text-tertiary
                    outline-none transition-colors
                    focus:border-primary
                    disabled:opacity-50
                    ${error ? "border-danger" : "border-border"}
                    ${className}
                `}
            />


            {error && (

                <p id={errorId} className="text-xs text-danger">

                    {error}

                </p>

            )}

        </div>

    );

}