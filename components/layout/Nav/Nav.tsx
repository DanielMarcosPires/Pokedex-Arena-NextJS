"use client";

import { ComponentProps, useEffect, useState } from "react";
import Menu from "../Menu/Modal";
import { BiMenu } from "react-icons/bi";

function readViewportWidth(): number {
    if (typeof window === "undefined") {
        return 0;
    }
    const innerWidth = window.innerWidth;
    return typeof innerWidth === "number" && Number.isFinite(innerWidth)
        ? innerWidth
        : 0;
}

export default function Nav({ children, ...props }: ComponentProps<"nav">) {
    const [width, setWidth] = useState<number>(0);
    const [isOpen, setIsOpen] = useState<boolean>(false);

    useEffect(() => {
        const handleResize = () => {
            setWidth(readViewportWidth());
        };

        handleResize();
        window.addEventListener("resize", handleResize);

        return () => {
            window.removeEventListener("resize", handleResize);
        };
    }, []);

    if (425 < width) {
        return <nav {...props}>{children}</nav>;
    }

    return (
        <>
            <button
                type="button"
                onClick={() => {
                    setIsOpen(!isOpen);
                }}
            >
                <BiMenu size={45} />
            </button>

            {isOpen && (
                <Menu
                    type=""
                    secondType=""
                    onClick={() => {
                        setIsOpen(false);
                    }}
                    onClose={() => {
                        setIsOpen(false);
                    }}
                >
                    {children}
                </Menu>
            )}
        </>
    );
}