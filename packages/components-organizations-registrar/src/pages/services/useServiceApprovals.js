/**
 * Copyright 2026 Velocity Team
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { useState } from 'react';
import { useCreate, useGetList, useNotify } from 'react-admin';
import useIsSuperuser from '../../utils/auth/useIsSuperuser.js';
import { formatServiceCount } from '../../utils/organizationServices.js';
import { dataResources } from '../../utils/remoteDataProvider.js';

const useServiceApprovals = (did, refetchOrganization) => {
  const notify = useNotify();
  const isSuperuser = useIsSuperuser();
  const [create] = useCreate();
  // The app bar already loads this list, so this normally reads it from the cache.
  const { data: organizations, refetch: refetchOrganizations } = useGetList(
    'organizations',
    undefined,
    { enabled: Boolean(isSuperuser), staleTime: Infinity },
  );
  const [confirmation, setConfirmation] = useState(null);
  const [lastCall, setLastCall] = useState(null);

  const changeApproval = async ({ isApproving, services }) => {
    const serviceIds = services.map(({ id }) => id);
    const call = { isApproving, serviceIds };
    setConfirmation(null);
    setLastCall({ ...call, isRunning: true });
    try {
      await create(
        isApproving ? dataResources.ACTIVATE_SERVICES : dataResources.DEACTIVATE_SERVICES,
        { data: { serviceIds }, meta: { organizationId: did } },
        { returnPromise: true },
      );
    } catch (error) {
      await refetchOrganization();
      // The API answers 400 without a code when a service in the batch is no longer approved.
      setLastCall({ ...call, mayBeStale: !isApproving && error.status === 400 });
      return;
    }
    await Promise.all([refetchOrganization(), refetchOrganizations()]);
    setLastCall(null);
    notify(`${formatServiceCount(serviceIds.length)} ${isApproving ? 'approved' : 'disapproved'}`);
  };

  return {
    approve: (service) => changeApproval({ isApproving: true, services: [service] }),
    askToApprove: (services) => setConfirmation({ isApproving: true, services }),
    askToDisapprove: (services) => setConfirmation({ isApproving: false, services }),
    cancel: () => setConfirmation(null),
    confirm: () => changeApproval(confirmation),
    confirmation,
    getCallState: (service) =>
      lastCall?.serviceIds.includes(service.id) ? describeCall(lastCall, service) : {},
    isBusy: Boolean(lastCall?.isRunning),
    isSuperuser,
    organizations,
  };
};

const describeCall = ({ isApproving, isRunning, mayBeStale }, { activated }) => {
  if (isRunning) {
    return { progress: `${isApproving ? 'Approving' : 'Disapproving'}. This takes a few seconds.` };
  }
  if (mayBeStale && !activated) {
    return {
      error: 'Someone else already disapproved this service. This is its latest status.',
    };
  }
  return { error: `Couldn’t ${isApproving ? 'approve' : 'disapprove'} this service. Try again.` };
};

export default useServiceApprovals;
