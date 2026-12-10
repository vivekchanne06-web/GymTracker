import type { ComponentPropsWithoutRef } from "react";


type ButtonVariant =
    | "primary"
    | "secondary"
    | "danger"
    | "ghost";

type ButtonSize = "sm" | "md" | "lg";


interface ButtonProps extends ComponentPropsWithoutRef<"button"> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
}


const variants: Record<ButtonVariant, string> = {
    primary: "bg-primary text-primary-foreground",
    secondary: "bg-fill text-text-primary",
    danger: "bg-danger text-white",
    ghost: "bg-transparent text-primary-text"
};


const sizes: Record<ButtonSize, string> = {
    sm: "min-h-11 px-3 py-2 text-sm",
    md: "min-h-11 px-4 py-2.5 text-sm",
    lg: "min-h-12 px-6 py-3 text-base"
};


export default function Button({
    variant = "primary",
    size = "md",
    loading = false,
    disabled,
    children,
    className = "",
    type = "button",
    ...props
}: ButtonProps) {

    return (

        <button
            {...props}
            type={type}
            disabled={disabled || loading}
            aria-busy={loading}
            className={`
                inline-flex items-center justify-center gap-2
                rounded-button font-semibold
                transition-all duration-200
                active:scale-[0.97]
                focus-visible:outline-2
                focus-visible:outline-primary
                focus-visible:outline-offset-2
                disabled:cursor-not-allowed
                disabled:opacity-50
                ${variants[variant]}
                ${sizes[size]}
                ${className}
            `}
        >

            {loading && (

                <span
                    aria-hidden="true"
                    className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                />

            )}

            {children}

        </button>

    );

}
