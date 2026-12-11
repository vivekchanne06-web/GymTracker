import { useState } from "react";

import { LoadingState } from "../components/ui/Feedback";
import Button from "../components/ui/Button";

import { useProfile } from "../hooks/useProfile";

import ProfileForm from "../components/profile/ProfileForm";

import api from "../api/axios";

import { formatDate } from "../utils/date";
import { getErrorMessage } from "../utils/apiError";

import {
    formatWeight,
    formatMeasurement
} from "../utils/format";


export default function ProfilePage() {

    const tracker = useProfile();

    const [loggingOut, setLoggingOut] = useState(false);

    const [logoutError, setLogoutError] = useState("");

    const [successMessage, setSuccessMessage] =
        useState<string | null>(null);


    const {
        profile,
        loading,
        saving,
        error,
        busy,
        needsRefresh
    } = tracker;


    // ==================== LOGOUT ====================

    const handleLogout = async () => {

        if (loggingOut) return;

        setLoggingOut(true);
        setLogoutError("");

        try {

            await api.post("/auth/logout");

            window.dispatchEvent(
                new Event("gymtracker:locked")
            );

        } catch (error) {

            setLogoutError(getErrorMessage(error));

        } finally {

            setLoggingOut(false);

        }

    };


    return (

        <div className="journal-layout profile-layout space-y-6">

            {/* Header */}

            <header className="space-y-4">

                <h1 className="text-2xl font-bold">
                    Personal Profile
                </h1>


                {/* Profile actions */}

                <div className="flex flex-wrap items-center gap-3">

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


                    <Button
                        variant="danger"
                        loading={loggingOut}
                        disabled={saving}
                        onClick={handleLogout}
                    >
                        Log out
                    </Button>

                </div>


                {logoutError && (

                    <p role="alert" className="text-danger">
                        {logoutError}
                    </p>

                )}

            </header>


            {/* Request status */}

            {loading && (
                <LoadingState>
                    Loading profile…
                </LoadingState>
            )}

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

                <p className="text-warning">
                    Refresh your profile before making changes.
                </p>

            )}


            {/* Profile overview */}

            {profile && (

                <section className="space-y-3 rounded-card bg-surface p-4">

                    <h2 className="text-xl font-bold">
                        {profile.name}
                    </h2>

                    <p>
                        Date of birth: {formatDate(profile.dateOfBirth)}
                    </p>

                    <p>
                        Gender: {profile.gender ?? "Not specified"}
                    </p>

                    <p>
                        Height: {profile.height} cm
                    </p>

                    <p>
                        Training frequency: {profile.trainingDaysPerWeek}
                        {" "}days/week
                    </p>

                    <p>
                        Target weight: {formatWeight(profile.targetWeight)}
                    </p>

                    <p>
                        Target waist: {formatMeasurement(profile.targetWaist)}
                    </p>


                    {/* Goals */}

                    <div className="flex flex-wrap gap-2">

                        {profile.fitnessGoals.map(goal => (

                            <span
                                key={goal}
                                className="rounded-chip bg-fill px-3 py-1"
                            >
                                {goal}
                            </span>

                        ))}

                    </div>


                    {/* Training start date */}

                    {profile.trainingStartedAt && (

                        <p>
                            Training started:{" "}

                            {formatDate(profile.trainingStartedAt)}
                        </p>

                    )}

                </section>

            )}


            {/* Profile form */}

            {!loading && (

                <section className="space-y-4 rounded-card bg-surface p-4">

                    <h2 className="text-xl font-bold">

                        {profile
                            ? "Edit Profile"
                            : "Create Profile"}

                    </h2>

                    <ProfileForm
                        key={
                            profile
                                ? `${profile._id}-${profile.updatedAt}`
                                : "new-profile"
                        }
                        profile={profile}
                        disabled={busy || needsRefresh || loggingOut}
                        onSave={async data => {

                            setSuccessMessage(null);

                            const result = await tracker.saveProfile(data);

                            if (result !== null) {

                                setSuccessMessage(
                                    "Profile saved successfully."
                                );

                                return true;

                            }

                            return false;

                        }}
                    />

                </section>

            )}

        </div>

    );

}