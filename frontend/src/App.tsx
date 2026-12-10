import { lazy } from "react";
import {
    BrowserRouter,
    Routes,
    Route,
    Navigate
} from "react-router-dom";

import AppLayout from "./components/layout/AppLayout";

const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const WorkoutPage = lazy(() => import("./pages/WorkoutPage"));
const ExercisesPage = lazy(() => import("./pages/ExercisesPage"));
const ExerciseDetailsPage = lazy(() => import("./pages/ExerciseDetailsPage"));
const WorkoutPlansPage = lazy(() => import("./pages/WorkoutPlansPage"));
const WorkoutHistoryPage = lazy(() => import("./pages/WorkoutHistoryPage"));
const WorkoutDetailsPage = lazy(() => import("./pages/WorkoutDetailsPage"));
const CalendarPage = lazy(() => import("./pages/CalendarPage"));
const BodyMeasurementsPage = lazy(() => import("./pages/BodyMeasurementsPage"));
const ProgressPage = lazy(() => import("./pages/ProgressPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));


export default function App() {

    return (

        <BrowserRouter>

            <Routes>

                <Route element={<AppLayout />}>

                    <Route index element={<DashboardPage />} />

                    <Route
                        path="workout"
                        element={<WorkoutPage />}
                    />

                    <Route
                        path="exercises"
                        element={<ExercisesPage />}
                    />

                    <Route
                        path="exercises/:slug"
                        element={<ExerciseDetailsPage />}
                    />

                    <Route
                        path="plans"
                        element={<WorkoutPlansPage />}
                    />

                    <Route
                        path="history"
                        element={<WorkoutHistoryPage />}
                    />

                    <Route
                        path="history/:sessionId"
                        element={<WorkoutDetailsPage />}
                    />

                    <Route
                        path="calendar"
                        element={<CalendarPage />}
                    />

                    <Route
                        path="measurements"
                        element={<BodyMeasurementsPage />}
                    />

                    <Route
                        path="progress"
                        element={<ProgressPage />}
                    />

                    <Route
                        path="profile"
                        element={<ProfilePage />}
                    />

                    <Route
                        path="*"
                        element={<Navigate to="/" replace />}
                    />

                </Route>

            </Routes>

        </BrowserRouter>

    );

}
