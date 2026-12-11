import {
    AlertTriangle,
    Archive,
    ArchiveRestore,
    ArrowLeft,
    BadgeCheck,
    Bell,
    Bot,
    CalendarDays,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    CircleCheck,
    CircleHelp,
    CirclePlus,
    Clock3,
    Cloud,
    Coffee,
    Copy,
    ExternalLink,
    FileText,
    Gavel,
    Globe2,
    Heart,
    HardDrive,
    Headset,
    Info,
    KeyRound,
    Layers,
    Link2,
    LoaderCircle,
    Pencil,
    SearchX,
    Server,
    Shapes,
    Shield,
    ShieldCheck,
    Terminal,
    Trash2,
    UserRound,
    WalletCards,
    X,
    type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Replace the 1.1 MB ligature font with small, tree-shakeable SVG icons.
const ICONS: Record<string, LucideIcon> = {
    add_circle: CirclePlus,
    archive: Archive,
    archive_restore: ArchiveRestore,
    arrow_back_ios_new: ArrowLeft,
    calendar_month: CalendarDays,
    category: Layers,
    check: Check,
    check_circle: CircleCheck,
    chevron_left: ChevronLeft,
    chevron_right: ChevronRight,
    chevron_up: ChevronUp,
    chevron_down: ChevronDown,
    close: X,
    cloud: Cloud,
    coffee: Coffee,
    content_copy: Copy,
    delete: Trash2,
    description: FileText,
    dns: Server,
    edit: Pencil,
    expand_more: ChevronDown,
    favorite: Heart,
    gavel: Gavel,
    help: CircleHelp,
    info: Info,
    key: KeyRound,
    keyboard_arrow_down: ChevronDown,
    keyboard_arrow_up: ChevronUp,
    language: Globe2,
    link: Link2,
    notifications: Bell,
    open_in_new: ExternalLink,
    payments: WalletCards,
    person: UserRound,
    progress_activity: LoaderCircle,
    schedule: Clock3,
    search_off: SearchX,
    security: ShieldCheck,
    shield: Shield,
    smart_toy: Bot,
    storage: HardDrive,
    support_agent: Headset,
    terminal: Terminal,
    verified_user: BadgeCheck,
    warning: AlertTriangle,
};

interface AppIconProps {
    name: string;
    className?: string;
}

export function AppIcon({ name, className }: AppIconProps) {
    const Icon = ICONS[name] ?? Shapes;

    return (
        <Icon
            aria-hidden="true"
            className={cn("app-icon inline-block h-[1em] w-[1em] shrink-0", className)}
            strokeWidth={2.1}
        />
    );
}
