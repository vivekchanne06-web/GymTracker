import { useState } from "react";
import type { FormEvent } from "react";

import {
    Gender,
    FitnessGoal
} from "../../types/profile.types";

import type {
    IProfile,
    ProfileInput
} from "../../types/profile.types";

import { getIndiaDate } from "../../utils/date";


interface ProfileFormProps {
    profile: IProfile | null;
    disabled: boolean;
    onSave: (data: ProfileInput) => Promise<boolean>;
}


export default function ProfileForm({
    profile,
    disabled,
    onSave
}: ProfileFormProps) {

    // ==================== STATE ====================

    const [goals, setGoals] = useState<FitnessGoal[]>(
        profile?.fitnessGoals ?? []
    );

    const [formError, setFormError] =
        useState<string | null>(null);

    const [maxBirthDate] = useState(() =>
        getIndiaDate(new Date(Date.now() - 86_400_000))
    );


    // ==================== TOGGLE GOAL ====================

    const toggleGoal = (goal: FitnessGoal) => {

        setGoals(previous =>
            previous.includes(goal)
                ? previous.filter(item => item !== goal)
                : [...previous, goal]
        );

    };


    // ==================== SAVE PROFILE ====================

    const handleSubmit = async (
        event: FormEvent<HTMLFormElement>
    ) => {

        event.preventDefault();

        if (disabled) return;

        setFormError(null);

        const formData = new FormData(event.currentTarget);

        const name = String(formData.get("name") ?? "").trim();

        if (!name) {

            setFormError("Name is required.");

            return;

        }

        if (goals.length === 0) {

            setFormError("Select at least one fitness goal.");

            return;

        }


        const data: ProfileInput = {

            name,

            dateOfBirth: String(
                formData.get("dateOfBirth")
            ),

            height: Number(
                formData.get("height")
            ),

            fitnessGoals: goals,

            trainingDaysPerWeek: Number(
                formData.get("trainingDaysPerWeek")
            )

        };


        const gender = formData.get("gender");

        if (gender === Gender.MALE || gender === Gender.FEMALE) {

            data.gender = gender;

        }


        const targetWeight = formData.get("targetWeight");

        if (typeof targetWeight === "string" && targetWeight.trim()) {

            data.targetWeight = Number(targetWeight);

        }


        const targetWaist = formData.get("targetWaist");

        if (typeof targetWaist === "string" && targetWaist.trim()) {

            data.targetWaist = Number(targetWaist);

        }


        await onSave(data);

    };


    // ==================== FORM ====================

    return (

        <form
            onSubmit={event => void handleSubmit(event)}
            className="space-y-5"
        >

            <fieldset disabled={disabled} className="space-y-5">

                {/* Name */}

                <label className="block space-y-1">

                    <span>Full Name</span>

                    <input
                        name="name"
                        type="text"
                        required
                        defaultValue={profile?.name ?? ""}
                        className="block w-full rounded-input border border-border bg-background p-3"
                    />

                </label>


                {/* Date of birth */}

                <label className="block space-y-1">

                    <span>Date of Birth</span>

                    <input
                        name="dateOfBirth"
                        type="date"
                        required
                        max={maxBirthDate}
                        defaultValue={
                            profile
                                ? getIndiaDate(
                                    new Date(profile.dateOfBirth)
                                )
                                : ""
                        }
                        className="block w-full rounded-input border border-border bg-background p-3"
                    />

                </label>


                {/* Gender */}

                <label className="block space-y-1">

                    <span>Gender (optional)</span>

                    <select
                        name="gender"
                        defaultValue={profile?.gender ?? ""}
                        className="block w-full rounded-input border border-border bg-background p-3"
                    >

                        <option value="">
                            Not specified
                        </option>

                        {Object.values(Gender).map(gender => (

                            <option key={gender} value={gender}>
                                {gender}
                            </option>

                        ))}

                    </select>

                </label>


                {/* Height */}

                <label className="block space-y-1">

                    <span>Height (cm)</span>

                    <input
                        name="height"
                        type="number"
                        min={1}
                        step="any"
                        required
                        defaultValue={profile?.height ?? ""}
                        className="block w-full rounded-input border border-border bg-background p-3"
                    />

                </label>


                {/* Fitness goals */}

                <section className="space-y-3">

                    <h3 className="font-semibold">
                        Fitness Goals
                    </h3>

                    {Object.values(FitnessGoal).map(goal => (

                        <label
                            key={goal}
                            className="flex items-center gap-3 rounded-input bg-fill p-3"
                        >

                            <input
                                type="checkbox"
                                checked={goals.includes(goal)}
                                onChange={() => toggleGoal(goal)}
                            />

                            {goal}

                        </label>

                    ))}

                </section>


                {/* Target weight */}

                <label className="block space-y-1">

                    <span>Target Weight (kg)</span>

                    <input
                        name="targetWeight"
                        type="number"
                        min={1}
                        step="any"
                        defaultValue={profile?.targetWeight ?? ""}
                        className="block w-full rounded-input border border-border bg-background p-3"
                    />

                </label>


                {/* Target waist */}

                <label className="block space-y-1">

                    <span>Target Waist (inches)</span>

                    <input
                        name="targetWaist"
                        type="number"
                        min={1}
                        step="any"
                        defaultValue={profile?.targetWaist ?? ""}
                        className="block w-full rounded-input border border-border bg-background p-3"
                    />

                </label>


                {/* Training frequency */}

                <label className="block space-y-1">

                    <span>Training Days Per Week</span>

                    <select
                        name="trainingDaysPerWeek"
                        defaultValue={profile?.trainingDaysPerWeek ?? 6}
                        className="block w-full rounded-input border border-border bg-background p-3"
                    >

                        {[1, 2, 3, 4, 5, 6, 7].map(days => (

                            <option key={days} value={days}>
                                {days} days
                            </option>

                        ))}

                    </select>

                </label>


                {/* Validation error */}

                {formError && (

                    <p className="text-danger">
                        {formError}
                    </p>

                )}


                {/* Submit */}

                <button
                    type="submit"
                    className="rounded-button bg-primary px-5 py-3 text-primary-foreground"
                >
                    Save Profile
                </button>

            </fieldset>

        </form>

    );

}