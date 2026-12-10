import {
    LayoutDashboard,
    Dumbbell,
    Library,
    ClipboardList,
    History,
    CalendarDays,
    Ruler,
    ChartLine,
    UserRound
} from "lucide-react";


export const navigation = [

    {
        label: "Dashboard",
        path: "/",
        icon: LayoutDashboard
    },

    {
        label: "Workout",
        path: "/workout",
        icon: Dumbbell
    },

    {
        label: "Exercises",
        path: "/exercises",
        icon: Library
    },

    {
        label: "Plans",
        path: "/plans",
        icon: ClipboardList
    },

    {
        label: "History",
        path: "/history",
        icon: History
    },

    {
        label: "Calendar",
        path: "/calendar",
        icon: CalendarDays
    },

    {
        label: "Measurements",
        path: "/measurements",
        icon: Ruler
    },

    {
        label: "Progress",
        path: "/progress",
        icon: ChartLine
    },

    {
        label: "Profile",
        path: "/profile",
        icon: UserRound
    }

];