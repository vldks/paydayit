"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { CalendarDays, LayoutGrid, List, Plus, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { hapticImpact } from "@/lib/api";

const ICON_PROPS = { className: "size-[21px]", strokeWidth: 2.15, "aria-hidden": true } as const;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// Generates a Snell's-law bevel displacement map for an arbitrary rounded pill.
// Used once at mount for both the outer glass dock and the active lens droplet.
function buildSnellBevelMap(
    width: number,
    height: number,
    radius: number,
    bezel: number,
    centerDoming = 0.08,
): string | null {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const img = ctx.createImageData(width, height);
    const data = img.data;
    const halfW = width / 2;
    const halfH = height / 2;
    const innerW = Math.max(0, halfW - radius);
    const innerH = Math.max(0, halfH - radius);

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const px = x + 0.5 - halfW;
            const py = y + 0.5 - halfH;
            const qx = Math.abs(px) - innerW;
            const qy = Math.abs(py) - innerH;
            const ox = Math.max(qx, 0);
            const oy = Math.max(qy, 0);
            const len = Math.hypot(ox, oy);
            const dist = radius - (len + Math.min(Math.max(qx, qy), 0));

            let dx = 0;
            let dy = 0;
            if (dist >= 0 && dist < bezel) {
                const t = 1 - dist / bezel;
                // Curved glass bevel profile approximating Snell's refraction near the rim
                const curve = Math.pow(t, 1.55);
                const nx = len > 0 ? (ox / len) * Math.sign(px) : qx > qy ? Math.sign(px) : 0;
                const ny = len > 0 ? (oy / len) * Math.sign(py) : qx > qy ? 0 : Math.sign(py);
                dx = -nx * curve;
                dy = -ny * curve;
            } else if (dist >= bezel && centerDoming > 0) {
                dx = -(px / halfW) * centerDoming;
                dy = -(py / halfH) * centerDoming;
            }

            const idx = (y * width + x) * 4;
            data[idx] = clamp(Math.round(128 + dx * 127), 0, 255);
            data[idx + 1] = clamp(Math.round(128 + dy * 127), 0, 255);
            data[idx + 2] = 128;
            data[idx + 3] = 255;
        }
    }

    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
}

export function BottomNav() {
    const pathname = usePathname();
    const router = useRouter();
    const { t } = useI18n();

    const navRef = useRef<HTMLElement>(null);
    const dockRef = useRef<HTMLDivElement>(null);
    const headGooRef = useRef<HTMLDivElement>(null);
    const tailGooRef = useRef<HTMLDivElement>(null);
    const lensRef = useRef<HTMLDivElement>(null);
    const dockFeImgRef = useRef<SVGFEImageElement>(null);
    const lensFeImgRef = useRef<SVGFEImageElement>(null);

    const uid = useId().replace(/:/g, "");
    const gooFilterId = `payday-liquid-goo-${uid}`;
    const dockFilterId = `payday-dock-refract-${uid}`;
    const lensFilterId = `payday-drop-refract-${uid}`;

    const [isVisible, setIsVisible] = useState(true);
    const [dragHoverIndex, setDragHoverIndex] = useState<number | null>(null);
    const suppressClickRef = useRef(false);

    const items = useMemo(
        () => [
            { value: "/add", href: "/add", label: t("nav.add"), icon: <Plus {...ICON_PROPS} /> },
            { value: "/", href: "/", label: t("nav.dashboard"), icon: <LayoutGrid {...ICON_PROPS} /> },
            { value: "/calendar", href: "/calendar", label: t("nav.calendar"), icon: <CalendarDays {...ICON_PROPS} /> },
            { value: "/list", href: "/list", label: t("nav.list"), icon: <List {...ICON_PROPS} /> },
            { value: "/settings", href: "/settings", label: t("nav.settings"), icon: <Settings {...ICON_PROPS} /> },
        ],
        [t],
    );

    const activeIndex = Math.max(0, items.findIndex((item) => item.value === pathname));
    const highlightedIndex = dragHoverIndex ?? activeIndex;

    // Physics state in refs so animations run at 60/120fps with zero React re-renders
    const physRef = useRef({
        initialized: false,
        slotW: 72,
        headX: 0,
        headVx: 0,
        targetX: 0,
        tailX: 0,
        tailVx: 0,
        tailWeight: 0, // 0 = merged/hidden under head, 1 = anchored at source creating liquid bridge
        wobble: 0,
        wobbleV: 0,
        lift: 0,
        liftTarget: 0,
        stiffness: 310,
        damping: 25,
        tailStiffness: 145,
        tailDamping: 17,
        isFar: false,
        isDragging: false,
        rafId: 0,
        lastTime: 0,
        reducedMotion: false,
    });

    const dragRef = useRef<{
        pointerId: number;
        startClientX: number;
        startDropX: number;
        moved: boolean;
        lastClientX: number;
        lastMoveTime: number;
        suppressNextClick: boolean;
    } | null>(null);

    // Warm primary routes on idle so tab switches happen immediately.
    useEffect(() => {
        const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
        if (connection?.saveData) return;
        const timer = window.setTimeout(() => {
            items.forEach((item) => {
                if (item.href !== pathname) router.prefetch(item.href);
            });
        }, 300);
        return () => window.clearTimeout(timer);
    }, [items, pathname, router]);

    // Generate Chromium SVG Snell refraction maps once for outer dock + sliding lens.
    useEffect(() => {
        const dock = dockRef.current;
        const dockImg = dockFeImgRef.current;
        const lensImg = lensFeImgRef.current;
        if (!dock || !dockImg || !lensImg) return;
        if (!/Chrom(?:e|ium)\//.test(navigator.userAgent)) return;

        const dockUrl = buildSnellBevelMap(320, 64, 32, 13, 0.03);
        const lensUrl = buildSnellBevelMap(96, 56, 28, 12, 0.08);
        if (!dockUrl || !lensUrl) return;

        dockImg.setAttribute("href", dockUrl);
        lensImg.setAttribute("href", lensUrl);
        dock.style.setProperty("--dock-refract-filter", `url("#${dockFilterId}")`);
        dock.style.setProperty("--drop-refract-filter", `url("#${lensFilterId}")`);
        dock.setAttribute("data-refract", "true");

        return () => {
            dock.removeAttribute("data-refract");
            dock.style.removeProperty("--dock-refract-filter");
            dock.style.removeProperty("--drop-refract-filter");
        };
    }, [dockFilterId, lensFilterId]);

    // Hide navigation while the on-screen keyboard is open.
    useEffect(() => {
        const update = () => {
            const viewport = window.visualViewport;
            if (!viewport) return;
            const keyboardOpen = viewport.height < window.innerHeight * 0.8;
            const tag = document.activeElement?.tagName;
            const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
            setIsVisible(!keyboardOpen && !typing);
        };
        window.visualViewport?.addEventListener("resize", update);
        document.addEventListener("focusin", update);
        document.addEventListener("focusout", update);
        return () => {
            window.visualViewport?.removeEventListener("resize", update);
            document.removeEventListener("focusin", update);
            document.removeEventListener("focusout", update);
        };
    }, []);

    // Render current droplet position + liquid gooey bridge + jelly wobble into DOM
    const paintFrame = () => {
        const dock = dockRef.current;
        const head = headGooRef.current;
        const tail = tailGooRef.current;
        const lens = lensRef.current;
        if (!dock || !head || !tail || !lens) return;

        const p = physRef.current;
        const inset = 5;
        const w = p.slotW;
        const dir = p.headVx >= 0 ? 1 : -1;
        const speedNorm = clamp(Math.abs(p.headVx) / 760, 0, 1);

        // Mild, organic Apple-style swell on drag + elastic stretch/wobble on transitions
        const liftScaleX = 1 + p.lift * 0.065;
        const liftScaleY = 1 + p.lift * 0.075;
        const stretchX = (p.isFar ? 0.24 : 0.14) * speedNorm + p.wobble * 0.12;
        const stretchY = -0.1 * speedNorm - p.wobble * 0.11;

        const sx = clamp(liftScaleX + stretchX, 0.86, 1.38);
        const sy = clamp(liftScaleY + stretchY, 0.84, 1.16);

        const xPos = inset + p.headX;
        const tailPos = inset + p.tailX;
        const shineX = 50 + dir * clamp(speedNorm * 28, 0, 26);

        // Position the single optical lens directly over the head droplet
        lens.style.width = `${w}px`;
        lens.style.transform = `translate3d(${xPos.toFixed(2)}px, ${(-p.lift * 1.2).toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
        dock.style.setProperty("--lens-shine-x", `${shineX.toFixed(1)}%`);
        dock.style.setProperty("--lens-lift", p.lift.toFixed(3));
        dock.style.setProperty("--lens-flow", clamp(Math.max(speedNorm, p.lift * 0.65), 0, 1).toFixed(3));

        // Position Head & Tail inside SVG Gooey container so they merge into one liquid bridge
        head.style.width = `${w}px`;
        head.style.transform = `translate3d(${xPos.toFixed(2)}px, 0px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

        const tailScale = clamp(0.45 + p.tailWeight * 0.55, 0.45, 1.0);
        tail.style.width = `${w}px`;
        tail.style.opacity = p.tailWeight > 0.03 ? p.tailWeight.toFixed(3) : "0";
        tail.style.transform = `translate3d(${tailPos.toFixed(2)}px, 0px, 0) scale(${(tailScale * (1 - speedNorm * 0.08)).toFixed(4)}, ${(tailScale * 0.92).toFixed(4)})`;
    };

    const startPhysicsLoop = () => {
        const p = physRef.current;
        if (p.rafId) return;
        p.lastTime = 0;

        const tick = (now: number) => {
            const dt = p.lastTime ? clamp((now - p.lastTime) / 1000, 0.004, 0.032) : 0.016;
            p.lastTime = now;

            if (!p.isDragging) {
                const headForce = (p.targetX - p.headX) * p.stiffness - p.headVx * p.damping;
                p.headVx += headForce * dt;
                p.headX += p.headVx * dt;
            }

            // Tail droplet chases head slightly slower to stretch the gooey liquid neck,
            // then dissolves smoothly once absorbed into head.
            const tailForce = (p.headX - p.tailX) * p.tailStiffness - p.tailVx * p.tailDamping;
            p.tailVx += tailForce * dt;
            p.tailX += p.tailVx * dt;

            const separation = Math.abs(p.headX - p.tailX);
            if (!p.isDragging && separation < p.slotW * 0.28 && Math.abs(p.headVx) < 35) {
                p.tailWeight = Math.max(0, p.tailWeight - dt * 5.2);
            } else if (p.isDragging) {
                // While dragging, tail stays tucked just behind head for subtle trailing meniscus
                p.tailWeight = clamp(Math.abs(p.headVx) / 420, 0, 0.72);
            }

            // Soft landing jelly-wobble spring when arriving cleanly at target
            const wobbleForce = -p.wobble * 240 - p.wobbleV * 13;
            p.wobbleV += wobbleForce * dt;
            p.wobble += p.wobbleV * dt;

            // Smooth lift envelope
            p.lift += (p.liftTarget - p.lift) * clamp(dt * 16, 0, 1);

            paintFrame();

            const settled =
                !p.isDragging &&
                Math.abs(p.targetX - p.headX) < 0.25 &&
                Math.abs(p.headVx) < 4 &&
                Math.abs(p.headX - p.tailX) < 0.5 &&
                p.tailWeight < 0.02 &&
                Math.abs(p.wobble) < 0.005 &&
                Math.abs(p.wobbleV) < 0.05 &&
                p.lift < 0.01;

            if (settled) {
                p.headX = p.targetX;
                p.tailX = p.targetX;
                p.headVx = 0;
                p.tailVx = 0;
                p.tailWeight = 0;
                p.wobble = 0;
                p.wobbleV = 0;
                p.lift = 0;
                paintFrame();
                p.rafId = 0;
                return;
            }

            p.rafId = requestAnimationFrame(tick);
        };

        p.rafId = requestAnimationFrame(tick);
    };

    // Measure tab width & respond cleanly to resize / route transitions
    useEffect(() => {
        const dock = dockRef.current;
        if (!dock) return;

        const p = physRef.current;
        p.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        const measureAndSnap = () => {
            const firstLink = dock.querySelector<HTMLElement>(".apple-dock-tab");
            if (!firstLink) return;
            const slotW = firstLink.getBoundingClientRect().width;
            if (slotW <= 0) return;

            p.slotW = slotW;
            const nextTarget = activeIndex * slotW;

            if (!p.initialized || p.reducedMotion) {
                p.initialized = true;
                p.headX = nextTarget;
                p.tailX = nextTarget;
                p.targetX = nextTarget;
                p.tailWeight = 0;
                p.lift = 0;
                paintFrame();
                return;
            }

            const prevTarget = p.targetX;
            if (Math.abs(nextTarget - prevTarget) > 2) {
                const distanceSlots = Math.round(Math.abs(nextTarget - prevTarget) / slotW);
                p.isFar = distanceSlots >= 2;
                p.targetX = nextTarget;

                // Anchor the gooey tail at the departing slot so it pours smoothly into the target
                if (p.tailWeight < 0.1) {
                    p.tailX = p.headX;
                }
                p.tailWeight = 1;

                if (p.isFar) {
                    // Multi-tab jump: brisk launch, lighter damping, crisp jelly settle on arrival
                    p.stiffness = 225;
                    p.damping = 19.5;
                    p.tailStiffness = 125;
                    p.tailDamping = 15.5;
                    p.wobbleV = 0.72;
                    p.liftTarget = 0.45;
                    window.setTimeout(() => {
                        if (!physRef.current.isDragging) physRef.current.liftTarget = 0;
                    }, 180);
                } else {
                    // Adjacent tab switch: viscous liquid bridge transfer with gentle landing
                    p.stiffness = 320;
                    p.damping = 24.5;
                    p.tailStiffness = 140;
                    p.tailDamping = 17.5;
                    p.wobbleV = 0.34;
                    p.liftTarget = 0.25;
                    window.setTimeout(() => {
                        if (!physRef.current.isDragging) physRef.current.liftTarget = 0;
                    }, 120);
                }

                startPhysicsLoop();
            } else {
                p.targetX = nextTarget;
                paintFrame();
            }
        };

        measureAndSnap();

        const observer = new ResizeObserver(() => {
            const firstLink = dock.querySelector<HTMLElement>(".apple-dock-tab");
            if (!firstLink) return;
            const newW = firstLink.getBoundingClientRect().width;
            if (newW > 0 && Math.abs(newW - p.slotW) > 0.5) {
                p.slotW = newW;
                p.targetX = activeIndex * newW;
                if (!p.isDragging && !p.rafId) {
                    p.headX = p.targetX;
                    p.tailX = p.targetX;
                }
                paintFrame();
            }
        });
        observer.observe(dock);

        return () => {
            observer.disconnect();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeIndex]);

    useEffect(() => {
        const p = physRef.current;
        return () => {
            if (p.rafId) cancelAnimationFrame(p.rafId);
        };
    }, []);

    // Direct touch/pointer scrubbing across tabs without duplicating or blowing up the droplet
    const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (!event.isPrimary || event.button !== 0) return;
        const dock = dockRef.current;
        if (!dock) return;

        const p = physRef.current;
        if (p.reducedMotion) return;

        dragRef.current = {
            pointerId: event.pointerId,
            startClientX: event.clientX,
            startDropX: p.headX,
            moved: false,
            lastClientX: event.clientX,
            lastMoveTime: performance.now(),
            suppressNextClick: false,
        };

        p.isDragging = true;
        p.liftTarget = 1;
        startPhysicsLoop();
    };

    const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        const dock = dockRef.current;
        if (!drag || event.pointerId !== drag.pointerId || !dock) return;

        const p = physRef.current;
        const delta = event.clientX - drag.startClientX;

        if (!drag.moved && Math.abs(delta) > 6) {
            drag.moved = true;
            dock.setPointerCapture(event.pointerId);
        }
        if (!drag.moved) return;

        const maxDropX = (items.length - 1) * p.slotW;
        const rawX = drag.startDropX + delta;
        // Soft rubber-banding at bar ends
        let clampedX = rawX;
        if (rawX < 0) clampedX = rawX * 0.25;
        else if (rawX > maxDropX) clampedX = maxDropX + (rawX - maxDropX) * 0.25;

        const now = performance.now();
        const dt = Math.max(0.008, (now - drag.lastMoveTime) / 1000);
        p.headVx = ((event.clientX - drag.lastClientX) / dt) * 0.75;
        drag.lastClientX = event.clientX;
        drag.lastMoveTime = now;

        p.headX = clampedX;
        const nearest = clamp(Math.round(clampedX / p.slotW), 0, items.length - 1);
        setDragHoverIndex(nearest);
    };

    const finishDrag = (event: ReactPointerEvent<HTMLDivElement>, cancelled = false) => {
        const drag = dragRef.current;
        const dock = dockRef.current;
        if (!drag || event.pointerId !== drag.pointerId) return;

        const p = physRef.current;
        p.isDragging = false;
        p.liftTarget = 0;

        if (dock?.hasPointerCapture(event.pointerId)) {
            dock.releasePointerCapture(event.pointerId);
        }

        const wasMoved = drag.moved;
        const targetIndex = wasMoved && !cancelled
            ? clamp(Math.round(p.headX / p.slotW), 0, items.length - 1)
            : activeIndex;

        dragRef.current = null;
        setDragHoverIndex(null);

        if (wasMoved && !cancelled) {
            suppressClickRef.current = true;
            window.setTimeout(() => {
                suppressClickRef.current = false;
            }, 60);
            p.wobbleV = 0.55;
            p.targetX = targetIndex * p.slotW;
            const targetItem = items[targetIndex];
            if (targetItem && targetItem.value !== pathname) {
                hapticImpact("light");
                router.push(targetItem.href);
            }
        }
        startPhysicsLoop();
    };

    return (
        <nav
            ref={navRef}
            className={cn("apple-nav-shell z-50", !isVisible && "apple-nav-hidden")}
            aria-label="Primary navigation"
        >
            {/* Hidden SVG filter definitions for Gooey liquid bridge + Snell refraction */}
            <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
                <defs>
                    <filter id={gooFilterId} colorInterpolationFilters="sRGB">
                        <feGaussianBlur in="SourceGraphic" stdDeviation="7.5" result="blur" />
                        <feColorMatrix
                            in="blur"
                            mode="matrix"
                            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10"
                            result="goo"
                        />
                    </filter>
                    <filter id={dockFilterId} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
                        <feImage ref={dockFeImgRef} result="dockMap" preserveAspectRatio="none" />
                        <feDisplacementMap in="SourceGraphic" in2="dockMap" scale="16" xChannelSelector="R" yChannelSelector="G" />
                    </filter>
                    <filter id={lensFilterId} x="-12%" y="-12%" width="124%" height="124%" colorInterpolationFilters="sRGB">
                        <feImage ref={lensFeImgRef} result="lensMap" preserveAspectRatio="none" />
                        <feDisplacementMap in="SourceGraphic" in2="lensMap" scale="14" xChannelSelector="R" yChannelSelector="G" />
                    </filter>
                </defs>
            </svg>

            <div
                ref={dockRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={(e) => finishDrag(e, false)}
                onPointerCancel={(e) => finishDrag(e, true)}
                onLostPointerCapture={(e) => finishDrag(e, true)}
                className="apple-glass-dock"
            >
                {/* Layer 1: Outer Liquid Glass capsule backdrop */}
                <span className="apple-dock-glass" aria-hidden="true" />

                {/* Layer 2: SVG Gooey metaball layer that smoothly bridges source -> target */}
                <div
                    className="apple-liquid-goo-layer"
                    style={{ filter: `url("#${gooFilterId}")` }}
                    aria-hidden="true"
                >
                    <div ref={tailGooRef} className="apple-goo-blob" />
                    <div ref={headGooRef} className="apple-goo-blob" />
                </div>

                {/* Layer 3: Single refracting optical droplet lens over current droplet head */}
                <div ref={lensRef} className="apple-lens-glaze" aria-hidden="true" />

                {/* Layer 4: Crisp semantic navigation links */}
                <div className="apple-dock-tabs">
                    {items.map((item, index) => {
                        const isActive = index === activeIndex;
                        const isHighlighted = index === highlightedIndex;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                prefetch={false}
                                draggable={false}
                                aria-current={isActive ? "page" : undefined}
                                onClick={(event) => {
                                    if (suppressClickRef.current) {
                                        suppressClickRef.current = false;
                                        event.preventDefault();
                                        return;
                                    }
                                    if (item.href !== pathname) hapticImpact("light");
                                }}
                                onPointerEnter={() => router.prefetch(item.href)}
                                onFocus={() => router.prefetch(item.href)}
                                className={cn(
                                    "apple-dock-tab",
                                    isHighlighted && "is-active",
                                )}
                            >
                                <span className="apple-dock-icon">{item.icon}</span>
                                <span className="apple-dock-label">{item.label}</span>
                            </Link>
                        );
                    })}
                </div>
            </div>
        </nav>
    );
}
