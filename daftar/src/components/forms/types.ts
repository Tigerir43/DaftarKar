import type { Direction, TransactionType } from '@/db/types';
import type { TransactionInput } from '@/services/finance';
import type { ObligationInput, InstallmentPlanInput } from '@/services/obligations';
import type { CustomerInput, FollowUpInput, LeadInput } from '@/services/crm';
import type { ProjectInput, TaskInput } from '@/services/projects';
import type { ReminderInput } from '@/services/reminders';
import type { GrowthActivityInput } from '@/services/growth';
import type { NoteInput, IdeaInput, AiToolInput } from '@/services/content';
import type { CampaignInput } from '@/services/marketing';

interface Common {
  /** called with the id of the saved record (used for nested "create & select" flows) */
  onSaved?: (id: string) => void;
  /** assigned by the UI store */
  _uid?: string;
}

export type FormRequest = Common &
  (
    | { type: 'transaction'; txType?: TransactionType; id?: string; initial?: Partial<TransactionInput> }
    | { type: 'account'; id?: string }
    | { type: 'obligation'; direction?: Direction; id?: string; initial?: Partial<ObligationInput> }
    | { type: 'obligation_payment'; obligationId: string }
    | { type: 'obligation_view'; id: string }
    | { type: 'installment_plan'; direction?: Direction; id?: string; initial?: Partial<InstallmentPlanInput> }
    | { type: 'installment_payment'; installmentId: string }
    | { type: 'installment_plan_view'; id: string }
    | { type: 'customer'; id?: string; initial?: Partial<CustomerInput> }
    | { type: 'lead'; id?: string; initial?: Partial<LeadInput> }
    | { type: 'lead_convert'; leadId: string }
    | { type: 'follow_up'; id?: string; initial?: Partial<FollowUpInput> }
    | { type: 'follow_up_complete'; id: string }
    | { type: 'interaction'; customerId?: string | null; leadId?: string | null }
    | { type: 'project'; id?: string; initial?: Partial<ProjectInput> }
    | { type: 'task'; id?: string; initial?: Partial<TaskInput> }
    | { type: 'reminder'; id?: string; initial?: Partial<ReminderInput> }
    | { type: 'growth_activity'; id?: string; initial?: Partial<GrowthActivityInput> }
    | { type: 'growth_goal'; id?: string }
    | { type: 'channel'; id?: string }
    | { type: 'campaign'; id?: string; initial?: Partial<CampaignInput> }
    | { type: 'idea'; id?: string; initial?: Partial<IdeaInput> }
    | { type: 'ai_tool'; id?: string; initial?: Partial<AiToolInput> }
    | { type: 'note'; id?: string; initial?: Partial<NoteInput> }
  );

export type FormType = FormRequest['type'];
