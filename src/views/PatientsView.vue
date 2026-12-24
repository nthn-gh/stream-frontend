<template>
  <div>
    <AddPatientModal
      :isOpen="showAddPatientModal"
      :therapistId="authStore.therapistProfile?.id || ''"
      @close="showAddPatientModal = false"
      @patientAdded="handlePatientAdded"
    />
    <PageHeader title="Patients">
      <template #actions>
        <AppButton variant="secondary" @click="router.push('/assign-exercise')">
          <AppIcon :icon="ClipboardCheck" size="sm" /> Assign Exercise
        </AppButton>
        <AppButton @click="showAddPatientModal = true">
          <AppIcon :icon="UserPlus" size="sm" /> Add Patient
        </AppButton>
      </template>
    </PageHeader>
    <PatientDirectory
      :key="route.fullPath"
      ref="directory"
      :patients="patientStore.patients"
      :loading="patientStore.isLoading"
      :failed="!!patientStore.error"
      :initial-search="typeof route.query.search === 'string' ? route.query.search : ''"
      :initial-status="typeof route.query.status === 'string' ? route.query.status : 'all'"
    />
  </div>
</template>

<script setup lang="ts">
import { onInitialLoad } from '@/startup/initialData'
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ClipboardCheck, UserPlus } from 'lucide-vue-next'
import AppIcon from '@/components/shared/AppIcon.vue'
import { usePatientStore } from '@/stores/patientStore'
import { useAuthStore } from '@/stores/authStore'
import AppButton from '@/components/shared/AppButton.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import PatientDirectory from '@/components/shared/PatientDirectory.vue'
import AddPatientModal from '@/components/modals/AddPatientModal.vue'

const router = useRouter()
const route = useRoute()
const patientStore = usePatientStore()
const authStore = useAuthStore()
const showAddPatientModal = ref(false)
const directory = ref<InstanceType<typeof PatientDirectory> | null>(null)

async function handlePatientAdded() {
  await patientStore.fetchPatients()
  directory.value?.firstPage()
}

onInitialLoad(() => patientStore.fetchPatients())
</script>
