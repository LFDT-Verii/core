import { useEffect, useState } from 'react';
import { useGetOne, useRedirect } from 'react-admin';
import { useAuth } from '@/utils/auth/AuthContext.js';
import useIsSuperuser from '@/utils/auth/useIsSuperuser.js';
import { dataResources } from '@/utils/remoteDataProvider.js';
import useSelectedOrganization from '@/state/selectedOrganizationState.js';

export const useCheckUserHasGroup = () => {
  const { user, getAccessTokenWithPopup } = useAuth();
  const isSuperuser = useIsSuperuser();
  const redirect = useRedirect();
  const [, setDid] = useSelectedOrganization();
  const {
    data: userData,
    isLoading: isUserDataLoading,
    isError,
  } = useGetOne(dataResources.USERS, {
    id: user.sub,
  });
  const userHasGroup = !!userData?.groupId;
  const [isLoading, setIsLoading] = useState(false);
  const [hasOrganisations, setHasOrganisations] = useState(false);

  useEffect(() => {
    const checkUserGroup = async () => {
      setIsLoading(true);
      try {
        if (userHasGroup || isSuperuser) {
          setHasOrganisations(true);
          return;
        }

        setDid('');
        if (!/organizations\/create/.test(window.location.pathname)) {
          redirect('create', 'organizations', undefined, undefined, { userHasGroup });
        }
      } catch (e) {
        if (e.error === 'consent_required') {
          await getAccessTokenWithPopup();
        }
        throw e;
      } finally {
        setIsLoading(false);
      }
    };
    if (isSuperuser !== undefined && !isUserDataLoading && (userData || isError)) {
      checkUserGroup();
    }
  }, [
    getAccessTokenWithPopup,
    redirect,
    setDid,
    setIsLoading,
    userHasGroup,
    isUserDataLoading,
    userData,
    isError,
    isSuperuser,
  ]);

  return {
    isLoading,
    hasOrganisations,
  };
};
