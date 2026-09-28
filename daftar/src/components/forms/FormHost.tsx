import type { ComponentType } from 'react';
import { useUI } from '@/store/ui';
import { ErrorBoundary } from '@/components/ui/States';
import { AccountForm, InstallmentPaymentForm, InstallmentPlanForm, ObligationForm, ObligationPaymentForm, TransactionForm } from './FinanceForms';
import { CustomerForm, FollowUpCompleteForm, FollowUpForm, InteractionForm, LeadConvertForm, LeadForm } from './CrmForms';
import { ProjectForm, ReminderForm, TaskForm } from './WorkForms';
import { AiToolForm, CampaignForm, ChannelForm, GrowthActivityForm, GrowthGoalForm, IdeaForm, NoteForm } from './MoreForms';
import { InstallmentPlanView, ObligationView } from './ViewModals';
import type { FormRequest, FormType } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const REGISTRY: Record<FormType, ComponentType<{ req: any; close: () => void }>> = {
  transaction: TransactionForm,
  account: AccountForm,
  obligation: ObligationForm,
  obligation_payment: ObligationPaymentForm,
  obligation_view: ObligationView,
  installment_plan: InstallmentPlanForm,
  installment_payment: InstallmentPaymentForm,
  installment_plan_view: InstallmentPlanView,
  customer: CustomerForm,
  lead: LeadForm,
  lead_convert: LeadConvertForm,
  follow_up: FollowUpForm,
  follow_up_complete: FollowUpCompleteForm,
  interaction: InteractionForm,
  project: ProjectForm,
  task: TaskForm,
  reminder: ReminderForm,
  growth_activity: GrowthActivityForm,
  growth_goal: GrowthGoalForm,
  channel: ChannelForm,
  campaign: CampaignForm,
  idea: IdeaForm,
  ai_tool: AiToolForm,
  note: NoteForm,
};

/** Renders every open form (stacked) so a form can open a nested form without losing its state. */
export function FormHost() {
  const forms = useUI((s) => s.forms);
  const close = useUI((s) => s.closeForm);
  return (
    <>
      {forms.map((req: FormRequest) => {
        const C = REGISTRY[req.type];
                return (
          <ErrorBoundary key={req._uid} fallback={null}>
            <C req={req} close={() => close(req._uid)} />
          </ErrorBoundary>
        );
      })}
    </>
  );
}
