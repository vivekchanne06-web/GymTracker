import {
    useEffect,
    useRef,
    useState
} from "react";

import * as profileService from "../services/profile.service";

import { getErrorMessage } from "../utils/apiError";

import type {
    IProfile,
    ProfileInput
} from "../types/profile.types";


export const useProfile = () => {

    // ==================== STATE ====================

    const [profile, setProfile] =
        useState<IProfile | null>(null);

    const [loading, setLoading] = useState(true);

    const [saving, setSaving] = useState(false);

    const [error, setError] =
        useState<string | null>(null);

    const [refreshCount, setRefreshCount] =
        useState(0);

    const [needsRefresh, setNeedsRefresh] =
        useState(true);


    // ==================== REFERENCES ====================

    const requestLock = useRef(true);

    const synchronizedRef = useRef(false);


    // ==================== FETCH PROFILE ====================

    useEffect(() => {

        let ignore = false;

        const fetchProfile = async () => {

            try {

                const data =
                    await profileService.getProfile();

                if (!ignore) {

                    setProfile(data);
                    setError(null);

                    synchronizedRef.current = true;
                    setNeedsRefresh(false);

                }

            } catch (error) {

                if (!ignore) {

                    setError(getErrorMessage(error));

                    synchronizedRef.current = false;
                    setNeedsRefresh(true);

                }

            } finally {

                if (!ignore) {

                    requestLock.current = false;
                    setLoading(false);

                }

            }

        };

        void fetchProfile();

        return () => {
            ignore = true;
        };

    }, [refreshCount]);


    // ==================== SAVE PROFILE ====================

    const saveProfile = async (
        data: ProfileInput
    ): Promise<IProfile | null> => {

        if (requestLock.current) {
            return null;
        }

        if (!synchronizedRef.current) {

            setError("Refresh your profile before saving.");

            return null;

        }

        requestLock.current = true;

        setSaving(true);
        setError(null);

        try {

            const updatedProfile =
                await profileService.saveProfile(data);

            setProfile(updatedProfile);

            return updatedProfile;

        } catch (error) {

            setError(getErrorMessage(error));

            synchronizedRef.current = false;
            setNeedsRefresh(true);

            return null;

        } finally {

            requestLock.current = false;

            setSaving(false);

        }

    };


    // ==================== REFRESH ====================

    const refresh = () => {

        if (requestLock.current) {
            return;
        }

        requestLock.current = true;

        setLoading(true);
        setError(null);

        setRefreshCount(previous => previous + 1);

    };


    // ==================== RETURN ====================

    return {

        profile,
        loading,
        saving,
        error,
        needsRefresh,

        busy: loading || saving,

        saveProfile,
        refresh

    };

};