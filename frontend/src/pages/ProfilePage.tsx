import SetupReminder from "../features/SetupReminder";
import Activity from "../features/Activity";
import Settings from "../features/Settings";
import ThemeSwitcher from "../components/common/ThemeSwitcher";
import { Initials } from "../components/ui/Kit";
import { useTheme } from "../hooks/useTheme";
import { Link } from "react-router-dom";
import { useState } from "react";

import { LoadingState } from "../components/ui/Feedback";
import Button from "../components/ui/Button";

import { useProfile } from "../hooks/useProfile";

import ProfileForm from "../components/profile/ProfileForm";

import api from "../api/axios";

import { formatDate } from "../utils/date";
import { getErrorMessage } from "../utils/apiError";

import { formatWeight, formatMeasurement } from "../utils/format";

export default function ProfilePage() {
    const { theme, setTheme } = useTheme();
    const tracker = useProfile();

    const [loggingOut, setLoggingOut] = useState(false);

    const [logoutError, setLogoutError] = useState("");

    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const { profile, loading, saving, error, busy, needsRefresh } = tracker;

    // ==================== LOGOUT ====================

    const handleLogout = async () => {
        if (loggingOut) return;

        setLoggingOut(true);
        setLogoutError("");

        try {
            await api.post("/auth/logout");

            window.dispatchEvent(new Event("gymtracker:locked"));
        } catch (error) {
            setLogoutError(getErrorMessage(error));
        } finally {
            setLoggingOut(false);
        }
    };

    return (
        <div className="stack profile-layout">
            {/* Header */}

            <header className="space-y-4">
                <h1 className="text-2xl font-bold">Personal Profile</h1>

                <Link className="tap" to="/measurements">
                    Body Measurements
                </Link>
                <div className="panel appearance-panel">
                    <h2>Appearance</h2>
                    <ThemeSwitcher theme={theme} onChange={setTheme} />
                </div>
            </header>
            <SetupReminder profile />

            {/* Request status */}

            {loading && <LoadingState>Loading profile…</LoadingState>}

            {saving && <p>Saving profile...</p>}

            {error && (
                <p role="alert" className="text-danger">
                    {error}
                </p>
            )}

            {successMessage && !error && (
                <p role="status" className="notice text-success">
                    {successMessage}
                </p>
            )}

            {needsRefresh && !loading && (
                <p className="text-warning">Refresh your profile before making changes.</p>
            )}

            {/* Profile overview */}

            {profile && (
                <section className="space-y-3 rounded-card bg-surface p-4">
                    <h2 className="row13 text-xl font-bold">
                        <Initials name={profile.name} />
                        {profile.name}
                    </h2>

                    <details className="profile-info">
                        <summary>Personal details and goals</summary>
                        <p>Date of birth: {formatDate(profile.dateOfBirth)}</p>

                        <p>Gender: {profile.gender ?? "Not specified"}</p>

                        {profile.height != null && <p>Height: {profile.height} cm</p>}

                        <p>Training frequency: {profile.trainingDaysPerWeek} days/week</p>

                        <p>Target weight: {formatWeight(profile.targetWeight)}</p>

                        <p>Target waist: {formatMeasurement(profile.targetWaist)}</p>

                        {/* Goals */}

                        <div className="flex flex-wrap gap-2">
                            {profile.fitnessGoals.map((goal) => (
                                <span key={goal} className="rounded-chip bg-fill px-3 py-1">
                                    {goal}
                                </span>
                            ))}
                        </div>

                        {/* Training start date */}

                        {profile.trainingStartedAt && (
                            <p>Training started: {formatDate(profile.trainingStartedAt)}</p>
                        )}
                    </details>
                </section>
            )}

            {/* Profile form */}

            {!loading && (
                <details className="panel profile-edit" open={!profile || undefined}>
                    <summary>{profile ? "Edit Profile" : "Create Profile"}</summary>

                    <ProfileForm
                        key={profile ? `${profile._id}-${profile.updatedAt}` : "new-profile"}
                        profile={profile}
                        disabled={busy || needsRefresh || loggingOut}
                        onSave={async (data) => {
                            setSuccessMessage(null);

                            const result = await tracker.saveProfile(data);

                            if (result !== null) {
                                setSuccessMessage("Profile saved successfully.");

                                return true;
                            }

                            return false;
                        }}
                    />
                </details>
            )}
            <details className="panel">
                <summary>Activity and health</summary>
                <Activity settings />
            </details>
            <Settings />
            <div className="between">
                <Button
                    variant="secondary"
                    disabled={busy || loggingOut}
                    onClick={() => {
                        setSuccessMessage(null);
                        tracker.refresh();
                    }}
                >
                    Refresh Profile
                </Button>
                <Button variant="secondary" loading={loggingOut} disabled={saving} onClick={handleLogout}>
                    Log out
                </Button>
            </div>
            {logoutError && (
                <p role="alert" className="text-danger">
                    {logoutError}
                </p>
            )}
        </div>
    );
}
