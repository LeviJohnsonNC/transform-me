import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Records } from '@/pages/Records';
import { WeightliftingPlan } from '@/pages/settings/WeightliftingPlan';
import { Navigation } from '@/components/Navigation';
import { TooltipProvider } from '@/components/ui/tooltip';
import { seedCoach } from './fakeSupabase';
import '@/index.css';

const params = new URLSearchParams(location.search);
if (params.get('screen') === 'coach') seedCoach();
const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } } });
function Fixture() {
  const [route, setRoute] = useState(params.get('screen') === 'settings' ? '/settings' : '/records');
  return <QueryClientProvider client={qc}><TooltipProvider>
    {route === '/settings' ? <WeightliftingPlan onBack={() => setRoute('/records')} /> : <Records />}
    <Navigation currentRoute={route} onNavigate={setRoute} />
  </TooltipProvider></QueryClientProvider>;
}
createRoot(document.getElementById('root')!).render(<Fixture />);
