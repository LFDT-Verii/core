/**
 * Copyright 2023 Velocity Team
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

import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Box, Button, Container, Stack, Typography } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { useGetOne, useRedirect, useUpdate } from 'react-admin';
import PropTypes from 'prop-types';
import { omit } from 'lodash-es';

import ListItem from '@/components/common/ListItem.jsx';
import Loading from '@/components/Loading.jsx';
import ApprovalDialog from '@/components/services/ApprovalDialog.jsx';
import ApprovalsPanel from '@/components/services/ApprovalsPanel.jsx';
import ServiceApproval from '@/components/services/ServiceApproval.jsx';
import ServicesEdit from '@/components/services/ServicesEdit.jsx';
import ServicesDelete from '@/components/services/ServicesDelete.jsx';
import useSelectedOrganization from '@/state/selectedOrganizationState.js';
import { dataResources } from '@/utils/remoteDataProvider.js';
import useParticipantAgreementState from '@/state/participantAgreementState.js';
import ServiceCreateForm from './ServiceCreateForm.jsx';
import { formatServiceCount, getServiceTitle } from '../../utils/organizationServices.js';
import { buildServiceContent } from './utils/buildServiceContent.js';
import useDeleteService from './useDeleteService.js';
import useServiceApprovals from './useServiceApprovals.js';

const SAVE_ERROR_MESSAGE =
  'We were unable to update your service with the details provided.  Please check to ensure you have provided valid information and then try again.';

// Service IDs repeat across organizations, and another tab can change the selected one.
// The key drops any open dialog or running call, so it can't apply to the wrong organization.
const ServicesList = (props) => {
  const [did] = useSelectedOrganization();
  return <OrganizationServicesList {...props} key={did} did={did} />;
};

const OrganizationServicesList = ({
  did,
  // override props, defaulting to your internal components
  EditComponent = ServicesEdit,
  CreateComponent = ServiceCreateForm,
  DeleteComponent = ServicesDelete,
  AdditionalServiceProperties = {},
  // eslint-disable-next-line complexity
}) => {
  const [params, setParams] = useSearchParams();
  const currentlyEditableServiceId = params.get('id');
  const [, setParticipantAgreementApproved] = useParticipantAgreementState();

  const {
    data,
    isLoading,
    isFetching,
    refetch: refetchOrganizationServices,
  } = useGetOne('organizations', { id: did }, { enabled: !!did });

  const { handleServiceDeleteConfirm, isDeletingService, serviceToDelete, setServiceToDelete } =
    useDeleteService(refetchOrganizationServices);
  const approvals = useServiceApprovals(did, refetchOrganizationServices);

  const services = useMemo(() => data?.services || [], [data?.services]);
  const servicesActivated = useMemo(
    () =>
      services.map((item) => ({
        ...item,
        activated: data?.activatedServiceIds?.includes(item.id) || false,
      })),
    [services, data],
  );

  const totalActivatedServices = servicesActivated.filter(({ activated }) => activated).length;
  const currentlyEditableService = useMemo(
    () =>
      currentlyEditableServiceId
        ? services.find((item) => item.id === currentlyEditableServiceId)
        : null,
    [services, currentlyEditableServiceId],
  );

  const [updateService] = useUpdate(undefined, undefined, {
    onSuccess: () => {
      setParticipantAgreementApproved(true);

      refetchOrganizationServices();
    },
  });

  // eslint-disable-next-line consistent-return
  const onSave = async (payload) => {
    try {
      await updateService(
        dataResources.SERVICES,
        {
          id: currentlyEditableService.id,
          data: {
            organizationId: did,
            payload: omit(payload, ['id', 'type']),
          },
        },
        { returnPromise: true },
      );
    } catch {
      return {
        serviceEndpoint: SAVE_ERROR_MESSAGE,
      };
    }
  };

  const editAction = useMemo(
    () => ({
      title: 'EDIT',
      icon: <EditIcon />,
      action: (id) => setParams({ id }),
      disabled: approvals.isBusy,
    }),
    [setParams, approvals.isBusy],
  );

  const deleteAction = useMemo(
    () => ({
      title: 'DELETE',
      icon: <DeleteIcon />,
      action: (id) => setServiceToDelete(id),
      disabled: approvals.isBusy,
    }),
    [setServiceToDelete, approvals.isBusy],
  );

  const isLoadingVisible = isLoading || (isFetching && !approvals.isBusy);
  const isApprovalVisible = approvals.isSuperuser && !isLoadingVisible;

  const redirect = useRedirect();
  const handleCloseEdit = () => {
    setParams({});
  };

  return (
    <Container maxWidth="xl" sx={{ mt: 5 }}>
      <Typography variant="h3">Manage Services</Typography>
      <Box sx={{ mt: 2, mb: 4, maxWidth: '720px' }}>
        <Typography variant="subtitle1">
          Setup the services your organization is to be offering across the Velocity Network™:
          Issuing, Verifying, Operating a Credential Agent and/or operating a Node.
        </Typography>
      </Box>
      {isApprovalVisible && data && (
        <ApprovalsPanel
          organization={data}
          isBusy={approvals.isBusy}
          onApproveAll={approvals.askToApprove}
          onDisapproveAll={approvals.askToDisapprove}
        />
      )}
      <Stack
        sx={{ mb: 2 }}
        flexDirection="row"
        justifyContent="space-between"
        alignItems="flex-end"
      >
        <Button
          variant="outlined"
          disabled={approvals.isBusy}
          onClick={() => redirect('create', 'services')}
        >
          Add service +
        </Button>
        {!approvals.isSuperuser && !!totalActivatedServices && (
          <Typography color="secondary.light" sx={{ fontSize: 14 }}>
            {`${formatServiceCount(totalActivatedServices)} approved`}
          </Typography>
        )}
      </Stack>
      {isLoadingVisible && <Loading sx={{ pt: '60px' }} />}
      {!isLoadingVisible &&
        // eslint-disable-next-line complexity
        servicesActivated.map((service) => (
          <ListItem
            key={service.id}
            id={service.id}
            title={getServiceTitle(service)}
            status={
              service.activated
                ? { title: 'APPROVED', color: 'primary.success' }
                : { title: 'NOT APPROVED', color: 'primary.main' }
            }
            showActions
            actions={[editAction, deleteAction]}
            content={[
              [
                { name: 'service id', value: service.id, isLink: false },
                { name: 'service endpoint', value: service.serviceEndpoint, isLink: false },
                ...buildServiceContent(service.credentialTypes, 'credential types'),
                ...buildServiceContent(service.name, 'wallet name'),
                ...buildServiceContent(service.logoUrl, 'logo url', true),
                ...buildServiceContent(service.supportedExchangeProtocols, 'protocols'),
                ...buildServiceContent(service.playStoreUrl, 'play store url'),
                ...buildServiceContent(service.googlePlayId, 'google play id'),
                ...buildServiceContent(service.appleAppStoreUrl, 'apple app store url'),
                ...buildServiceContent(service.appleAppId, 'apple app id'),
                ...(AdditionalServiceProperties && AdditionalServiceProperties[service.type]
                  ? [
                      {
                        name: AdditionalServiceProperties[service.type]?.name,
                        value: AdditionalServiceProperties[service.type]?.value,
                        isLink: AdditionalServiceProperties[service.type]?.isLink || false,
                      },
                    ]
                  : []),
              ],
            ]}
            footer={
              isApprovalVisible && (
                <ServiceApproval
                  service={service}
                  isBusy={approvals.isBusy}
                  {...approvals.getCallState(service)}
                  onApprove={() => approvals.approve(service)}
                  onDisapprove={() => approvals.askToDisapprove([service])}
                />
              )
            }
          />
        ))}
      {approvals.confirmation && (
        <ApprovalDialog
          {...approvals.confirmation}
          organization={data}
          organizations={approvals.organizations}
          onClose={approvals.cancel}
          onConfirm={approvals.confirm}
        />
      )}
      <EditComponent
        onClose={handleCloseEdit}
        onSave={onSave}
        selectedService={currentlyEditableService}
      />
      <CreateComponent onServiceCreated={refetchOrganizationServices} services={services} />
      <DeleteComponent
        isLoading={isDeletingService}
        onClose={() => setServiceToDelete(null)}
        onConfirm={handleServiceDeleteConfirm}
        selectedService={serviceToDelete}
      />
    </Container>
  );
};
// eslint-disable-next-line better-mutation/no-mutation
OrganizationServicesList.propTypes = {
  did: PropTypes.string.isRequired,
  EditComponent: PropTypes.elementType,
  CreateComponent: PropTypes.elementType,
  DeleteComponent: PropTypes.elementType,
  // eslint-disable-next-line react/forbid-prop-types
  AdditionalServiceProperties: PropTypes.object,
};

export default ServicesList;
