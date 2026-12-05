import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getLeads, subscribeLeads, Lead } from '@/lib/pipelineService';

// Subcomponentes del SaaS OS
import AdminLayout, { AdminTab } from '@/components/admin/AdminLayout';
import DashboardTab from '@/components/admin/DashboardTab';
import PipelineTab from '@/components/admin/PipelineTab';
import TasksTab from '@/components/admin/TasksTab';
import ScraperTab from '@/components/admin/ScraperTab';
import ContractsTab from '@/components/admin/ContractsTab';
import ProjectsTab from '@/components/admin/ProjectsTab';
import SubscriptionsTab from '@/components/admin/SubscriptionsTab';
import FinancesTab from '@/components/admin/FinancesTab';
import TelemetryTab from '@/components/admin/TelemetryTab';
import ContentCampaignsTab from '@/components/admin/campaigns/ContentCampaignsTab';
import ClientsTab from '@/components/admin/clients/ClientsTab';
import LaunchesTab from '@/components/admin/launches/LaunchesTab';
import SupportTab from '@/components/admin/support/SupportTab';
import StorageTab from '@/components/admin/storage/StorageTab';
import ContentCreatorTab from '@/components/admin/campaigns/ContentCreatorTab';
import { useAuth } from '@/context/AuthContext';

const ADMIN_ONLY_TABS: AdminTab[] = ['subscriptions', 'finances', 'contracts', 'projects', 'telemetry', 'storage'];

const AdminPanel: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAdmin } = useAuth();

  // Tab activo sincronizado con query params (?tab=...)
  const rawTab = (searchParams.get('tab') as AdminTab) || 'dashboard';
  const initialTab = (!isAdmin && ADMIN_ONLY_TABS.includes(rawTab)) ? 'pipeline' : rawTab;
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);

  const [leads, setLeads] = useState<Lead[]>([]);
  useEffect(() => {
    // Leads compartidos desde Supabase + realtime: si Facu mueve una tarjeta,
    // acá se refleja al instante.
    const loadLeads = () => {
      getLeads()
        .then(setLeads)
        .catch((e) => console.error('Error cargando leads', e));
    };
    loadLeads();
    const unsubscribeLeads = subscribeLeads(loadLeads);
    return unsubscribeLeads;
  }, []);

  // Interceptar si un vendedor intenta acceder a un tab restringido por URL
  useEffect(() => {
    const currentTabFromUrl = (searchParams.get('tab') as AdminTab) || 'dashboard';
    if (!isAdmin && ADMIN_ONLY_TABS.includes(currentTabFromUrl)) {
      setActiveTab('pipeline');
      setSearchParams({ tab: 'pipeline' });
    } else if (currentTabFromUrl !== activeTab) {
      setActiveTab(currentTabFromUrl);
    }
  }, [isAdmin, searchParams]);

  const handleTabChange = (tab: AdminTab) => {
    if (!isAdmin && ADMIN_ONLY_TABS.includes(tab)) {
      setActiveTab('pipeline');
      setSearchParams({ tab: 'pipeline' });
      return;
    }
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const handleLeadImported = (newLead: Lead) => {
    setLeads((prev) => [newLead, ...prev]);
  };

  return (
    <AdminLayout
      currentTab={activeTab}
      onTabChange={handleTabChange}
      onCreateLeadClick={() => {
        handleTabChange('pipeline');
      }}
    >
      {/* 1. DASHBOARD VIEW */}
      {activeTab === 'dashboard' && (
        <DashboardTab
          leads={leads}
          onNavigateTab={handleTabChange}
        />
      )}

      {/* 2. SCRAPER & PROSPECTION VIEW */}
      {activeTab === 'scraper' && (
        <ScraperTab
          onLeadImported={handleLeadImported}
          onNavigateToPipeline={() => handleTabChange('pipeline')}
        />
      )}

      {/* TAREAS: tablero de post-its compartido */}
      {activeTab === 'tasks' && <TasksTab />}

      {/* 3. PIPELINE KANBAN VIEW */}
      {activeTab === 'pipeline' && (
        <PipelineTab
          leads={leads}
          onLeadsChange={(updated) => setLeads(updated)}
        />
      )}

      {/* 5. CONTRACTS VIEW (SOLO ADMIN) */}
      {activeTab === 'contracts' && isAdmin && <ContractsTab leads={leads} />}

      {/* 6. CREDENCIALES & PROYECTOS (VAULT) VIEW (SOLO ADMIN) */}
      {activeTab === 'projects' && isAdmin && <ProjectsTab />}

      {/* 7. SUSCRIPCIONES & ABONOS DE CLIENTES (SOLO ADMIN) */}
      {activeTab === 'subscriptions' && isAdmin && <SubscriptionsTab leads={leads} />}

      {/* 8. FINANZAS & DÉBITOS OPERATIVOS (SOLO ADMIN) */}
      {activeTab === 'finances' && isAdmin && <FinancesTab />}

      {/* 9. CENTRO DE CONTROL & TELEMETRÍA NOC (SOLO ADMIN) */}
      {activeTab === 'telemetry' && isAdmin && <TelemetryTab />}

      {activeTab === 'storage' && isAdmin && <StorageTab onNavigateTab={handleTabChange} />}
      {activeTab === 'content_creator' && <ContentCreatorTab preflight={searchParams.get('preflight') || undefined} />}
      {activeTab === 'clients' && <ClientsTab onNavigateTab={handleTabChange} />}
      {activeTab === 'content_campaigns' && <ContentCampaignsTab />}

      {/* Lanzamientos: vendedor en solo lectura, sin acciones */}
      {activeTab === 'support' && <SupportTab />}
      {activeTab === 'launches' && <LaunchesTab readOnly={!isAdmin} />}

    </AdminLayout>
  );
};

export default AdminPanel;
