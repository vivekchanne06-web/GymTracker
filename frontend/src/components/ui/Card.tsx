import type { ComponentPropsWithoutRef } from "react";


interface CardProps extends ComponentPropsWithoutRef<"div"> {
    glass?: boolean;
}


export default function Card({
    glass = false,
    children,
    className = "",
    ...props
}: CardProps) {

    return (

        <div
            {...props}
            className={`
                rounded-card border border-border p-5
                ${glass ? "glass-card" : "bg-surface"}
                ${className}
            `}
        >

            {children}

        </div>

    );

}