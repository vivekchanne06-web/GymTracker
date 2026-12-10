import { LoadingState } from "../components/ui/Feedback";
import { useState } from "react";

import { useProfile } from "../hooks/useProfile";

import ProfileForm from "../components/profile/ProfileForm";

import { formatDate } from "../utils/date";

import {
    formatWeight,
    formatMeasurement
} from "../utils/format";


export default function ProfilePage() {

    const tracker = useProfile();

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


    return (

        <div className="journal-layout profile-layout space-y-6">

            {/* Header */}

            <header className="space-y-3">

                <h1 className="text-2xl font-bold">
                    Personal Profile
                </h1>

                <button
                    onClick={() => {

                        setSuccessMessage(null);

                        tracker.refresh();

                    }}
                    disabled={busy}
                >
                    Refresh Profile
                </button>

            </header>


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

                    <p>Height: {profile.height} cm</p>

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
                        disabled={busy || needsRefresh}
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
