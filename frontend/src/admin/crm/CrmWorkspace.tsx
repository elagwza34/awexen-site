import { useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArrowRight, Check, Download, Edit3, Loader2, Mail, MessageCircle, Phone, Plus, Printer, RefreshCw, Search, Users } from 'lucide-react';
import { useConfirmDialog } from '../../components/ConfirmDialog';
import { loadCrm, loadCrmExport, loadInvoicePrint, removePayment, saveRecord, updateClientsInBulk } from './api';
import CrmEditor, { type EditorKind, type EditorState } from './CrmEditor';
import { activityKinds, clientStages, dateLabel, dealStages, exportCsv, exportExcel, isOverdue, labelFor, money, paidFor, paymentMethods, priorities, summarize, today, type Client, type CrmData, type Deal, type Invoice, type Task } from './model';
import { printInvoice } from './printInvoice';
import { useLanguage } from '../../context/LanguageContext';
import CrmIntake from './CrmIntake';
import CrmOverview from './CrmOverview';
import LeadQualification, { qualificationLabels, scoreLabels } from './LeadQualification';
import LeadScoringSettings from './LeadScoringSettings';
import PipelineSettings from './PipelineSettings';
import { DealHistory, LinkedQuotation } from './LeadHistory';
import { loadLeadProfiles, loadPipelineStages, type LeadProfile } from './leadApi';
import MetaIntegrationPanel, { MetaFeedbackEligibility } from '../meta/MetaIntegrationPanel';
import MarketingAnalyticsPanel from '../meta/MarketingAnalyticsPanel';
import CrmNotifications from '../meta/CrmNotifications';
import SavedClientFilters from './SavedClientFilters';
import './crm.css';

const empty: CrmData={clients:[],deals:[],tasks:[],activities:[],payments:[],contacts:[],members:[],invoices:[]};
const tables:Record<EditorKind,string>={client:'clients',deal:'crm_deals',task:'crm_tasks',activity:'crm_activities',payment:'crm_payments',contact:'crm_contacts',invoice:'crm_invoices'};
const tabs=[
  ['overview','نظرة عامة','Overview'], ['leads','العملاء المحتملون','Leads'], ['clients','العملاء','Clients'],
  ['pipeline','خط المبيعات','Pipeline'], ['tasks','المهام والمتابعات','Follow-ups'],
  ['invoices','الفواتير والتحصيل','Invoices'], ['intake','الطلبات الواردة','Intake'],
  ['reports','التقارير','Reports'], ['scoring','قواعد التقييم','Scoring rules'], ['stageSettings','إعدادات المراحل','Pipeline settings'], ['integration','تكامل Meta','Meta integration'],
] as const;
type Tab=typeof tabs[number][0];

function Empty({children}: {children:ReactNode}) {return <div className="crm-empty">{children}</div>;}
function Stat({label,value,note}: {label:string;value:string|number;note?:string}) {return <div className="crm-stat"><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>;}

export default function CrmWorkspace({permissions,userId,isOwner = false}: {permissions:ReadonlySet<string>;userId:string;isOwner?:boolean}) {
  const {lang}=useLanguage();
  const en=lang==='en';
  const tr=(ar:string,english:string)=>en?english:ar;
  const cache=useQueryClient();
  const query=useQuery({queryKey:['crm-workspace',userId],queryFn:loadCrm,staleTime:15000});
  const data=query.data ?? empty;
  const leadQuery=useQuery({queryKey:['crm-lead-profiles',userId],queryFn:loadLeadProfiles,staleTime:15000});
  const profiles=useMemo(()=>new Map(leadQuery.data?.map(profile=>[profile.client_id,profile])),[leadQuery.data]);
  const [tab,setTab]=useState<Tab>('overview');
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [detailTab,setDetailTab]=useState('summary');
  const [editor,setEditor]=useState<EditorState|null>(null);
  const [search,setSearch]=useState('');
  const [stage,setStage]=useState('');
  const [owner,setOwner]=useState('');
  const [source,setSource]=useState('');
  const [classification,setClassification]=useState('');
  const [qualification,setQualification]=useState('');
  const [draggedDeal,setDraggedDeal]=useState<string|null>(null);
  const [showArchived,setShowArchived]=useState(false);
  const [taskFilter,setTaskFilter]=useState('open');
  const [pipelineStage,setPipelineStage]=useState('lead');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [reportFrom,setReportFrom]=useState('');
  const [reportTo,setReportTo]=useState('');
  const [page,setPage]=useState(1);
  const [bulkSelection,setBulkSelection]=useState<ReadonlySet<string>>(new Set());
  const [bulkAssignee,setBulkAssignee]=useState('');
  const {confirm,confirmDialog}=useConfirmDialog();
  const canCreate=permissions.has('clients.create');
  const canEdit=permissions.has('clients.edit');
  const canDelete=permissions.has('clients.delete');
  const canExport=permissions.has('clients.export');
  const canAssign=permissions.has('clients.assign');
  const canManageDeals=permissions.has('clients.manage_deals');
  const canViewAnalytics=permissions.has('clients.view_analytics');
  const canManageScoring=permissions.has('clients.manage_scoring');
  const canManageIntegration=isOwner && permissions.has('clients.manage_integration');
  const canViewQuotes=['quotes.view','quotes.view_sensitive','quotes.view_financial'].every(permission=>permissions.has(permission));
  const canReadFinance=permissions.has('clients.view_financial');
  const canManageFinance=canReadFinance && permissions.has('clients.manage');
  const canManageStages=permissions.has('clients.manage');
  const pipelineQuery=useQuery({queryKey:['crm-pipeline-stages',userId],queryFn:loadPipelineStages});
  const pipelineStages=pipelineQuery.data?.map(item=>[item.key,tr(item.label_ar,item.label_en),item.default_probability] as const) ?? dealStages;
  const canWrite=(kind:EditorKind,editing:boolean)=>(editing?canEdit:canCreate)
    && (!['invoice','payment'].includes(kind) || canManageFinance)
    && (kind !== 'deal' || (canReadFinance && canManageDeals));
  const selected=data.clients.find(c=>c.id===selectedId);
  const clientById=useMemo(()=>new Map(data.clients.map(c=>[c.id,c])),[data.clients]);
  const activeClients=data.clients.filter(c=>!c.archived_at);
  const activeIds=new Set(activeClients.map(c=>c.id));
  const activeDeals=data.deals.filter(d=>activeIds.has(d.client_id));
  const stats=summarize(data.deals,data.payments);
  const memberName=(id:string|null)=>data.members.find(m=>m.user_id===id)?.full_name || (id===userId ? tr('أنا','Me') : id ? tr('موظف','Employee') : tr('غير معيّن','Unassigned'));
  const clientName=(id:string)=>clientById.get(id)?.name ?? 'عميل';
  const refresh=async()=>{
    await Promise.all([
      cache.invalidateQueries({queryKey:['crm-workspace',userId]}),
      cache.invalidateQueries({queryKey:['crm-lead-profiles',userId]}),
      cache.invalidateQueries({queryKey:['crm-deal-stage-history',userId]}),
    ]);
  };
  const openClient=(id:string)=>{setSelectedId(id);setDetailTab('summary');setError('');};
  const openEditor=(kind:EditorKind,record?:object,clientId=selectedId ?? undefined)=>{
    if(!canWrite(kind,Boolean(record)))return;
    setEditor({kind,id:(record as {id?:string})?.id,clientId,values:record as Record<string,unknown>|undefined});
  };
  const run=async(action:()=>Promise<unknown>)=>{
    if(busy)return;setBusy(true);setError('');
    try{await action();await refresh();}catch(e){setError((e as {message?:string}).message || 'تعذر تنفيذ العملية. حاول مرة أخرى.');}finally{setBusy(false);}
  };
  const mutate=async(table:string,values:Record<string,unknown>,id:string)=>{await saveRecord(table,values,id);};
  const saveEditor=async(values:Record<string,unknown>)=>{if(!editor || !canWrite(editor.kind,Boolean(editor.id)))throw new Error('Save permission required.');await saveRecord(tables[editor.kind],values,editor.id);await refresh();};
  const archiveClient=async(client:Client)=>{
    if(!canDelete || !canEdit)return;
    if(!await confirm({title:client.archived_at?'استعادة العميل؟':'أرشفة العميل؟',description:client.archived_at?'سيظهر العميل مرة أخرى ضمن العملاء النشطين.':'سيُخفى من القائمة النشطة مع الاحتفاظ بالصفقات والفواتير وسجل التواصل. المهام المفتوحة ستظل ظاهرة للمتابعة.',confirmLabel:client.archived_at?'استعادة':'أرشفة'}))return;
    await run(()=>mutate('clients',{archived_at:client.archived_at?null:new Date().toISOString()},client.id));
  };
  const exportClients=(format:'csv'|'excel')=>void run(async()=>{
    if(!canExport)return;
    const current=await loadCrmExport<Client>('clients');
    const ids=new Set(filteredClients.map(client=>client.id));
    const headers=['الاسم','الشركة','البريد','الهاتف','المصدر','المرحلة','المسؤول','المتابعة','الوسوم'];
    const rows=current.filter(c=>ids.has(c.id)).map(c=>[c.name,c.company,c.email,c.phone,c.source,labelFor(clientStages,c.stage),memberName(c.owner_id),c.next_follow_up ?? '',c.tags.join('، ')]);
    if(format==='excel')exportExcel('awexen-clients.xml',headers,rows);
    else exportCsv('awexen-clients.csv',headers,rows);
  });
  const leadState=(client:Client,profile?:LeadProfile)=>profile?.qualification_state ?? (client.stage==='qualified'?'qualified':'pending');
  const matchesOwner=(id:string|null)=>!owner || (owner==='unassigned' ? !id : id===owner);
  const sources=[...new Set(data.clients.map(client=>client.source).filter(Boolean))].sort();
  const filteredClients=data.clients.filter(client=>{
    const profile=profiles.get(client.id);
    return Boolean(client.archived_at)===showArchived
      && (tab!=='leads' || ['lead','qualified','lost'].includes(client.stage))
      && (!stage || client.stage===stage) && matchesOwner(client.owner_id)
      && (!source || client.source===source)
      && (!classification || (profile?.classification ?? 'unscored')===classification)
      && (!qualification || leadState(client,profile)===qualification)
      && [client.name,client.company,client.phone,client.email,client.source,...client.tags].join(' ').toLowerCase().includes(search.trim().toLowerCase());
  });
  const pageCount=Math.max(1,Math.ceil(filteredClients.length/24));
  const shownPage=Math.min(page,pageCount);
  const visibleClients=filteredClients.slice((shownPage-1)*24,shownPage*24);
  const bulkTargets=visibleClients.filter(client=>bulkSelection.has(client.id)).map(client=>client.id);
  const canBulkAssign=canAssign && canEdit;
  const canBulkArchive=canDelete && canEdit && !showArchived;
  const toggleBulkClient=(id:string,selected:boolean)=>{
    setBulkSelection(current=>{
      const next=new Set(current);
      if(selected)next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const bulkUpdate=async(operation:'assign'|'archive')=>{
    if(!bulkTargets.length || (operation==='assign' ? !canBulkAssign || !bulkAssignee : !canBulkArchive))return;
    if(operation==='archive' && !await confirm({
      title:tr('أرشفة العملاء المحددين؟','Archive selected clients?'),
      description:tr('تبقى الصفقات والمتابعات والسجلات المرتبطة متاحة.','Related deals, follow-ups and records are kept.'),
      confirmLabel:tr('أرشفة','Archive'),
    }))return;
    await run(async()=>{
      await updateClientsInBulk(bulkTargets,operation,operation==='assign'?bulkAssignee:null);
      setBulkSelection(new Set());
      setBulkAssignee('');
    });
  };
  const filteredDeals=activeDeals.filter(d=>matchesOwner(d.owner_id) && [d.title,d.service,clientName(d.client_id)].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const filteredTasks=data.tasks.filter(t=>(!selectedId || t.client_id===selectedId) && matchesOwner(t.assignee_id) && [t.title,clientName(t.client_id)].join(' ').toLowerCase().includes(search.trim().toLowerCase()) && (taskFilter==='all' || taskFilter==='overdue' ? taskFilter==='all' || isOverdue(t) : taskFilter==='today' ? t.status==='open' && t.due_date===today() : t.status===taskFilter)).sort((a,b)=>a.due_date.localeCompare(b.due_date));
  const changeTab=(next:Tab)=>{
    setTab(next);setSelectedId(null);setSearch('');setStage('');setOwner('');setSource('');
    setClassification('');setQualification('');setShowArchived(false);setPage(1);setError('');setBulkSelection(new Set());setBulkAssignee('');
  };
  const moveDeal=(deal:Deal,next:string)=>{
    if (busy || !canWrite('deal',true) || deal.stage===next) return;
    const target=pipelineStages.find(([key])=>key===next);
    if (!target) return;
    if (['lost','unqualified','won'].includes(next)) {
      openEditor('deal',{...deal,stage:next,probability:target[2]},deal.client_id);
      return;
    }
    void run(()=>mutate('crm_deals',{stage:next,probability:target[2]},deal.id));
  };
  const onDealDrop=(event:DragEvent<HTMLElement>,next:string)=>{
    event.preventDefault();
    const deal=filteredDeals.find(item=>item.id===draggedDeal);
    setDraggedDeal(null);
    if (deal) moveDeal(deal,next);
  };
  const taskCard=(task:Task)=><article key={task.id} className="crm-card"><div className="crm-card-heading"><div><h3>{task.title}</h3><button type="button" className="crm-text-button" onClick={()=>openClient(task.client_id)}>{clientName(task.client_id)}</button></div><span className={`crm-badge ${isOverdue(task)?'crm-danger':''}`}>{task.status==='done'?'مكتملة':task.status==='cancelled'?'ملغاة':isOverdue(task)?'متأخرة':'مفتوحة'}</span></div><p>{task.notes}</p><div className="crm-meta"><span>{dateLabel(task.due_date)}</span><span>{labelFor(priorities,task.priority)}</span><span>{memberName(task.assignee_id)}</span></div><div className="crm-actions"><button type="button" className="admin-button-secondary" disabled={!canWrite('task',true)} onClick={()=>openEditor('task',task,task.client_id)}><Edit3 className="h-4 w-4"/>تعديل</button>{task.status==='open' && <button disabled={busy || !canEdit} type="button" className="admin-button-secondary" onClick={()=>void run(()=>mutate('crm_tasks',{status:'done'},task.id))}><Check className="h-4 w-4"/>إكمال</button>}</div></article>;
  const dealCard=(deal:Deal)=><article key={deal.id} className="crm-card" draggable={!busy && canWrite('deal',true)} onDragStart={event=>{event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',deal.id);setDraggedDeal(deal.id);}} onDragEnd={()=>setDraggedDeal(null)}><div className="crm-card-heading"><div><h3>{deal.title}</h3><button type="button" onClick={()=>openClient(deal.client_id)} className="crm-text-button">{clientName(deal.client_id)}</button></div><button type="button" className="admin-icon-button" aria-label={`تعديل صفقة ${deal.title}`} disabled={!canWrite('deal',true)} onClick={()=>openEditor('deal',deal,deal.client_id)}><Edit3 className="h-4 w-4"/></button></div><strong className="crm-amount">{money(deal.value)}</strong><div className="crm-meta"><span>{deal.probability}% احتمال الإغلاق</span><span>{dateLabel(deal.expected_close)}</span><span>{memberName(deal.owner_id)}</span></div><label className="crm-field"><span>مرحلة الصفقة</span><select disabled={busy || !canWrite('deal',true)} className="admin-input" value={deal.stage} onChange={event=>moveDeal(deal,event.target.value)}>{pipelineStages.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></article>;
  const printAuthorizedInvoice = async (invoiceId: string) => {
    if (!canExport || !canReadFinance) return;
    const popup = window.open('', '_blank', 'width=900,height=800');
    if (!popup) { setError('Allow popups to print the invoice.'); return; }
    popup.opener = null;
    try {
      const printable = await loadInvoicePrint(invoiceId);
      printInvoice(popup, printable.invoice, printable.client, printable.payments);
    } catch (error) {
      popup.close();
      setError(error instanceof Error ? error.message : 'Invoice export failed.');
    }
  };
  const invoiceCard=(invoice:Invoice)=>{
    const paid=data.payments.filter(p=>p.invoice_id===invoice.id).reduce((sum,p)=>sum+Number(p.amount),0);
    const overdue=invoice.status==='issued' && invoice.due_on<today() && paid<invoice.total;
    return <article className="crm-card" key={invoice.id}><div className="crm-card-heading"><div><h3>AWX-{invoice.invoice_number}</h3><button className="crm-text-button" type="button" onClick={()=>openClient(invoice.client_id)}>{clientName(invoice.client_id)}</button></div><span className={`crm-badge ${overdue?'crm-danger':''}`}>{invoice.status==='draft'?'مسودة':invoice.status==='cancelled'?'ملغاة':paid>=invoice.total?'مدفوعة':overdue?'متأخرة':paid>0?'مدفوعة جزئيًا':'صادرة'}</span></div><strong className="crm-amount">{money(invoice.total)}</strong><div className="crm-meta"><span>استحقاق {dateLabel(invoice.due_on)}</span><span>مدفوع {money(paid)}</span><span>متبقٍ {money(Math.max(0,invoice.total-paid))}</span></div><div className="crm-actions">
      {canExport && canReadFinance && <button type="button" className="admin-button-secondary" onClick={()=>void printAuthorizedInvoice(invoice.id)}><Printer className="h-4 w-4"/>PDF</button>}
      {canManageFinance && canEdit && invoice.status==='draft' && <><button type="button" className="admin-button-secondary" disabled={!canWrite('invoice',true)} onClick={()=>openEditor('invoice',invoice,invoice.client_id)}>تعديل</button><button type="button" disabled={busy} className="admin-button-primary" onClick={()=>void (async()=>{if(await confirm({title:'إصدار الفاتورة؟',description:'بعد الإصدار لن يمكن تعديل البنود أو القيمة. يمكنك طباعة الفاتورة أو تسجيل دفعاتها.',confirmLabel:'إصدار'})) await run(()=>mutate('crm_invoices',{status:'issued'},invoice.id));})()}>إصدار</button></>}
      {canManageFinance && canCreate && invoice.status==='issued' && <button type="button" className="admin-button-secondary" onClick={()=>setEditor({kind:'payment',clientId:invoice.client_id,values:{deal_id:invoice.deal_id,invoice_id:invoice.id,amount:Math.max(0,invoice.total-paid)}})}>تسجيل دفعة</button>}
      {canManageFinance && canEdit && invoice.status!=='cancelled' && paid===0 && <button type="button" disabled={busy} className="crm-text-button" onClick={()=>void (async()=>{if(await confirm({title:'إلغاء الفاتورة؟',description:'سيبقى سجل الفاتورة محفوظًا بحالة ملغاة.',tone:'danger'})) await run(()=>mutate('crm_invoices',{status:'cancelled'},invoice.id));})()}>إلغاء الفاتورة</button>}
    </div></article>;
  };

  return <div className="crm-workspace">
    <div className="crm-toolbar"><div><p className="crm-eyebrow">AWEXEN CRM</p><h2 className="text-xl font-extrabold">إدارة علاقات العملاء</h2><p className="mt-1 text-sm text-white/55">من أول تواصل إلى إغلاق الصفقة والتحصيل.</p></div><div className="crm-actions"><button type="button" className="admin-button-secondary" disabled={query.isFetching} onClick={()=>void query.refetch()} aria-label="تحديث CRM"><RefreshCw className={`h-4 w-4 ${query.isFetching?'animate-spin':''}`}/></button><button type="button" className="admin-button-primary" disabled={!canWrite(selected?'deal':'client',false)} onClick={()=>openEditor(selected?'deal':'client')}><Plus className="h-4 w-4"/>{selected?'صفقة جديدة':'عميل جديد'}</button></div></div>
    <CrmNotifications userId={userId}/>
    {leadQuery.error && <div role="alert" className="crm-error">{tr('تعذر تحميل بيانات التأهيل','Could not load lead qualification')}</div>}
    {query.error && <div role="alert" className="crm-error">تعذر تحميل CRM: {(query.error as Error).message}<button className="crm-text-button" type="button" onClick={()=>void query.refetch()}>إعادة المحاولة</button></div>}
    {error && <div role="alert" className="crm-error">{error}</div>}
    {query.isLoading ? <div className="crm-empty"><Loader2 className="h-6 w-6 animate-spin"/>جارٍ تحميل مساحة العملاء...</div> : query.data && <>
      {!selected && <>
        <nav className="crm-tabs" aria-label={tr('أقسام CRM','CRM sections')}>{tabs
          .filter(([key])=>canReadFinance || !['pipeline','invoices'].includes(key))
          .filter(([key])=>key!=='intake' || canCreate)
          .filter(([key])=>key!=='reports' || canViewAnalytics)
          .filter(([key])=>key!=='scoring' || canManageScoring)
          .filter(([key])=>key!=='stageSettings' || canManageStages)
          .filter(([key])=>key!=='integration' || canManageIntegration)
          .map(([key,ar,english])=><button key={key} type="button" aria-current={tab===key?'page':undefined} className={tab===key?'is-active':''} onClick={()=>changeTab(key)}>{tr(ar,english)}</button>)}</nav>
      </>}
      {!selected && ['leads','clients','pipeline','tasks'].includes(tab) && <div className="crm-filters"><label className="crm-search"><Search className="h-4 w-4"/><input value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="ابحث بالاسم، الشركة أو الهاتف..." aria-label="البحث في CRM"/></label><select aria-label="فلتر الموظف المسؤول" className="admin-input" value={owner} onChange={e=>{setOwner(e.target.value);setPage(1);}}><option value="">{tr('كل الموظفين','All employees')}</option><option value="unassigned">{tr('غير معيّن','Unassigned')}</option>{data.members.map(m=><option key={m.user_id} value={m.user_id}>{m.full_name || m.user_id}</option>)}</select>
        {['clients','leads'].includes(tab) && <><select aria-label="فلتر مرحلة العميل" className="admin-input" value={stage} onChange={e=>{setStage(e.target.value);setPage(1);}}><option value="">كل المراحل</option>{clientStages.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select><select aria-label={tr('فلتر المصدر','Filter by source')} className="admin-input" value={source} onChange={event=>{setSource(event.target.value);setPage(1);}}>
          <option value="">{tr('كل المصادر','All sources')}</option>{sources.map(key=><option key={key} value={key}>{key}</option>)}
        </select>
        {tab==='leads' && <>
          <select className="admin-input" aria-label={tr('فلتر التأهيل','Filter by qualification')} value={qualification} onChange={event=>{setQualification(event.target.value);setPage(1);}}>
            <option value="">{tr('كل حالات التأهيل','All qualification states')}</option>
            {Object.entries(qualificationLabels).map(([key,[ar,english]])=><option key={key} value={key}>{tr(ar,english)}</option>)}
          </select>
          <select className="admin-input" aria-label={tr('فلتر الدرجة','Filter by score')} value={classification} onChange={event=>{setClassification(event.target.value);setPage(1);}}>
            <option value="">{tr('كل الدرجات','All scores')}</option>
            <option value="unscored">{tr('بدون درجة','Unscored')}</option>
            {Object.entries(scoreLabels).map(([key,[ar,english]])=><option key={key} value={key}>{tr(ar,english)}</option>)}
          </select>
        </>}
        <label className="crm-check"><input type="checkbox" checked={showArchived} onChange={e=>{setShowArchived(e.target.checked);setPage(1);}}/>الأرشيف</label>
        <button className="admin-button-secondary" type="button" disabled={!canExport || busy} onClick={()=>exportClients('csv')}><Download className="h-4 w-4"/>CSV</button>
        <button className="admin-button-secondary" type="button" disabled={!canExport || busy} onClick={()=>exportClients('excel')}><Download className="h-4 w-4"/>Excel</button></>}
      </div>}
      {!selected && ['clients','leads'].includes(tab) && <SavedClientFilters key={`${userId}:${tab}`} userId={userId} list={tab}
        filters={{owner,stage,source,classification,qualification,showArchived}}
        onRestore={filters=>{
          setOwner(filters.owner);setStage(filters.stage);setSource(filters.source);setClassification(filters.classification);
          setQualification(filters.qualification);setShowArchived(filters.showArchived);setSearch('');setPage(1);setBulkSelection(new Set());
        }}/>}
      {selected ? <>
        <button type="button" className="crm-text-button" onClick={()=>{setSelectedId(null);setSearch('');}}><ArrowRight className="h-4 w-4"/>العودة إلى CRM</button>
        <section className="crm-client-header"><div className="crm-avatar"><Users className="h-7 w-7"/></div><div className="min-w-0 flex-1"><h2 className="break-words text-xl font-extrabold">{selected.name}</h2><p className="text-white/55">{selected.company || 'عميل فردي'} · {labelFor(clientStages,selected.stage)}</p><div className="crm-meta"><span>المسؤول: {memberName(selected.owner_id)}</span><span>المصدر: {selected.source}</span>{selected.archived_at && <span>مؤرشف</span>}</div></div><div className="crm-actions"><button className="admin-button-secondary" type="button" disabled={!canWrite('client',true)} onClick={()=>openEditor('client',selected)}>تعديل الملف</button><button type="button" className="admin-icon-button" aria-label={selected.archived_at?'استعادة العميل':'أرشفة العميل'} disabled={busy || !canEdit || !canDelete} onClick={()=>void archiveClient(selected)}><Archive className="h-4 w-4"/></button></div></section>
        <div className="crm-actions">{selected.phone && <><a className="admin-button-secondary" href={`tel:${selected.phone}`}><Phone className="h-4 w-4"/>اتصال</a><a className="admin-button-secondary" href={`https://wa.me/${selected.phone.replace(/\D/g,'').replace(/^01/,'201')}`} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4"/>واتساب</a></>}{selected.email && <a className="admin-button-secondary" href={`mailto:${selected.email}`}><Mail className="h-4 w-4"/>بريد</a>}<button className="admin-button-secondary" type="button" disabled={!canWrite('activity',false)} onClick={()=>openEditor('activity')}>تسجيل تواصل</button><button className="admin-button-secondary" type="button" disabled={!canWrite('task',false)} onClick={()=>openEditor('task')}>إضافة مهمة</button></div>
        <nav className="crm-tabs" aria-label="تفاصيل العميل">{[
          ['summary','الملف','Profile'],['qualification','التأهيل','Qualification'],['deals','الصفقات','Deals'],
          ['tasks','المهام','Tasks'],['activity','سجل التواصل','Activity'],['finance','الفواتير والمدفوعات','Invoices & payments']
        ].filter(([key])=>canReadFinance || !['deals','finance'].includes(key)).map(([key,ar,english])=><button key={key} type="button" className={detailTab===key?'is-active':''} onClick={()=>setDetailTab(key)}>{tr(ar,english)}</button>)}</nav>
        {detailTab==='qualification' && <>
          <LeadQualification key={selected.id} client={selected} userId={userId} profile={profiles.get(selected.id)} canEdit={canEdit} onSaved={refresh}/>
          {canManageIntegration && selected.source==='meta_lead_ads' && <MetaFeedbackEligibility key={selected.id} clientId={selected.id}/>}
        </>}
        {detailTab==='summary' && <>
          <div className="crm-stats">{canReadFinance && <><Stat label="قيمة الصفقات" value={money(data.deals.filter(d=>d.client_id===selected.id && !['lost','unqualified'].includes(d.stage)).reduce((sum,d)=>sum+Number(d.value),0))}/><Stat label="المحصل" value={money(data.payments.filter(p=>p.client_id===selected.id).reduce((sum,p)=>sum+Number(p.amount),0))}/></>}<Stat label="مهام مفتوحة" value={data.tasks.filter(t=>t.client_id===selected.id && t.status==='open').length}/><Stat label="المتابعة القادمة" value={dateLabel(selected.next_follow_up)}/></div>
          <div className="crm-card"><h3>بيانات العميل</h3><dl className="crm-details">{[['البريد',selected.email],['الهاتف',selected.phone],['الخدمة',selected.service],['العنوان',selected.address],['الموقع',selected.website],['الأولوية',labelFor(priorities,selected.priority)],['الوسوم',selected.tags.join('، ')],['تاريخ الإضافة',dateLabel(selected.created_at)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl><h3 className="mt-4">ملاحظات</h3><p className="whitespace-pre-wrap">{selected.notes || 'لا توجد ملاحظات.'}</p></div>
          {canViewQuotes && selected.origin_table==='quote_requests' && <LinkedQuotation client={selected} userId={userId}/>}
          <div className="crm-section-heading"><h3>جهات الاتصال</h3><button type="button" className="admin-button-secondary" disabled={!canWrite('contact',false)} onClick={()=>openEditor('contact')}><Plus className="h-4 w-4"/>جهة اتصال</button></div><div className="crm-card-grid">{data.contacts.filter(c=>c.client_id===selected.id).map(contact=><div className="crm-card" key={contact.id}><div className="crm-card-heading"><div><h3>{contact.name}</h3><p>{contact.job_title}</p></div><button className="admin-icon-button" type="button" aria-label={`تعديل ${contact.name}`} disabled={!canWrite('contact',true)} onClick={()=>openEditor('contact',contact)}><Edit3 className="h-4 w-4"/></button></div><p dir="ltr">{contact.email}</p><p dir="ltr">{contact.phone}</p></div>)}</div>
        </>}
        {detailTab==='deals' && canReadFinance && <><div className="crm-section-heading"><h3>صفقات العميل</h3><button className="admin-button-primary" type="button" disabled={!canWrite('deal',false)} onClick={()=>openEditor('deal')}>صفقة جديدة</button></div><div className="crm-card-grid">{data.deals.filter(d=>d.client_id===selected.id).map(dealCard)}</div>{!data.deals.some(d=>d.client_id===selected.id) && <Empty>لا توجد صفقات. أضف أول صفقة لهذا العميل.</Empty>}<DealHistory clientId={selected.id} deals={data.deals} userId={userId} nameFor={memberName} stages={pipelineStages}/></>}
        {detailTab==='tasks' && <><div className="crm-section-heading"><h3>مهام العميل</h3><button className="admin-button-primary" type="button" disabled={!canWrite('task',false)} onClick={()=>openEditor('task')}>مهمة جديدة</button></div><div className="crm-card-grid">{data.tasks.filter(t=>t.client_id===selected.id).sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(taskCard)}</div></>}
        {detailTab==='activity' && <><button className="admin-button-primary" type="button" disabled={!canWrite('activity',false)} onClick={()=>openEditor('activity')}>تسجيل تواصل جديد</button><div className="crm-timeline">{data.activities.filter(a=>a.client_id===selected.id).map(a=><article key={a.id} className="crm-card"><div className="crm-card-heading"><span className="crm-badge">{labelFor(activityKinds,a.kind)}</span><time>{dateLabel(a.created_at)} · {new Date(a.created_at).toLocaleTimeString('ar-EG',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit'})}</time></div><p className="whitespace-pre-wrap">{a.body}</p><small>{memberName(a.created_by)}</small></article>)}</div></>}
        {detailTab==='finance' && canReadFinance && <>
          <div className="crm-section-heading"><h3>الفواتير</h3>{canManageFinance && canCreate && <div className="crm-actions"><button className="admin-button-primary" type="button" disabled={!canWrite('invoice',false)} onClick={()=>openEditor('invoice')}>فاتورة جديدة</button><button className="admin-button-secondary" type="button" disabled={!canWrite('payment',false)} onClick={()=>openEditor('payment')}>تسجيل دفعة</button></div>}</div><div className="crm-card-grid">{data.invoices.filter(i=>i.client_id===selected.id).map(invoiceCard)}</div>
          <h3 className="font-bold">سجل المدفوعات</h3>{data.payments.filter(p=>p.client_id===selected.id).map(payment=><div className="crm-card" key={payment.id}><div className="crm-card-heading"><strong>{money(payment.amount)}</strong><span>{dateLabel(payment.paid_on)}</span></div><p>{data.deals.find(d=>d.id===payment.deal_id)?.title} · {labelFor(paymentMethods,payment.method)}</p><p>{payment.reference} {payment.notes}</p>{canManageFinance && canDelete && <button className="crm-text-button" disabled={busy} type="button" onClick={()=>void (async()=>{if(await confirm({title:'إلغاء الدفعة؟',description:'ستُحذف الدفعة من حساب التحصيل، مع بقاء عملية الإلغاء في سجل العميل.',tone:'danger',confirmLabel:'إلغاء الدفعة'}))await run(()=>removePayment(payment.id));})()}>إلغاء الدفعة</button>}</div>)}
        </>}
      </> : <>
        {tab==='overview' && <CrmOverview data={data} profiles={profiles} canReadFinance={canReadFinance} onLeads={()=>changeTab('leads')} onFollowUps={()=>changeTab('tasks')}/>}
        {tab==='scoring' && canManageScoring && <LeadScoringSettings userId={userId}/>}
        {tab==='stageSettings' && canManageStages && (pipelineQuery.data?.length ? <PipelineSettings stages={pipelineQuery.data} onSaved={pipelineQuery.refetch}/> : <Empty>{pipelineQuery.isLoading ? tr('جارٍ تحميل المراحل…','Loading stages…') : tr('تعذر تحميل المراحل','Could not load stages')}</Empty>)}
        {tab==='integration' && canManageIntegration && <MetaIntegrationPanel userId={userId}/>}
        {['clients','leads'].includes(tab) && <>
          {(canBulkAssign || canBulkArchive) && bulkTargets.length>0 && <div className="crm-actions">
            <span>{bulkTargets.length} {tr('محدد','selected')}</span>
            {canBulkAssign && <>
              <select className="admin-input" aria-label={tr('الموظف للتعيين الجماعي','Bulk assignee')} value={bulkAssignee} onChange={event=>setBulkAssignee(event.target.value)}>
                <option value="">{tr('اختر موظفًا','Choose an employee')}</option>
                {data.members.map(member=><option key={member.user_id} value={member.user_id}>{member.full_name}</option>)}
              </select>
              <button className="admin-button-secondary" type="button" disabled={busy || !bulkAssignee} onClick={()=>void bulkUpdate('assign')}>{tr('تعيين المحدد','Assign selected')}</button>
            </>}
            {canBulkArchive && <button className="admin-button-secondary" type="button" disabled={busy} onClick={()=>void bulkUpdate('archive')}>{tr('أرشفة المحدد','Archive selected')}</button>}
            <button className="crm-text-button" type="button" onClick={()=>setBulkSelection(new Set())}>{tr('إلغاء التحديد','Clear selection')}</button>
          </div>}
          <div className="crm-section-heading"><span className="text-sm text-white/55">{filteredClients.length} عميل</span></div><div className="crm-card-grid">{visibleClients.map(client=><article key={client.id} className="crm-card">{(canBulkAssign || canBulkArchive) && <label className="crm-check">
            <input type="checkbox" checked={bulkSelection.has(client.id)} onChange={event=>toggleBulkClient(client.id,event.target.checked)} />
            {tr("تحديد","Select")} {client.name}
          </label>}<div className="crm-card-heading"><button type="button" className="text-right" onClick={()=>openClient(client.id)}><h3>{client.name}</h3><p>{client.company || 'عميل فردي'}</p></button><span className="crm-badge">{labelFor(clientStages,client.stage)}</span></div><p dir="ltr" className="break-all text-right">{client.email || client.phone || 'لا توجد بيانات تواصل'}</p><div className="crm-meta"><span>{memberName(client.owner_id)}</span><span>{client.source}</span><span>{labelFor(priorities,client.priority)}</span>{tab==='leads' && <><span>{tr(...qualificationLabels[leadState(client,profiles.get(client.id))])}</span>{profiles.get(client.id)?.score!=null && <span className="crm-badge">{profiles.get(client.id)?.score}/100</span>}</>}</div>{client.next_follow_up && <p className={client.next_follow_up<today()?'crm-danger':''}>متابعة {dateLabel(client.next_follow_up)}</p>}<div className="crm-tags">{client.tags.map(tag=><span key={tag}>{tag}</span>)}</div><div className="crm-actions"><button className="admin-button-secondary" type="button" onClick={()=>openClient(client.id)}>فتح ملف العميل</button><button type="button" className="admin-icon-button" disabled={!canWrite('client',true)} onClick={()=>openEditor('client',client,client.id)} aria-label={`تعديل ${client.name}`}><Edit3 className="h-4 w-4"/></button></div></article>)}</div>{!filteredClients.length && <Empty>لا توجد نتائج. أضف عميلًا جديدًا أو حوّل طلبًا من «الطلبات الواردة».</Empty>}{filteredClients.length>24 && <div className="crm-actions"><button type="button" className="admin-button-secondary" disabled={shownPage===1} onClick={()=>setPage(shownPage-1)}>السابق</button><span>{shownPage} / {pageCount}</span><button className="admin-button-secondary" type="button" disabled={shownPage>=pageCount} onClick={()=>setPage(shownPage+1)}>التالي</button></div>}
        </>}
        {tab==='pipeline' && canReadFinance && <><div className="crm-section-heading"><p className="text-sm text-white/55">حدّث مرحلة الصفقة من بطاقتها؛ تُحفظ التغييرات في سجل العميل.</p><button className="admin-button-primary" type="button" disabled={!canWrite('deal',false)} onClick={()=>openEditor('deal')}>صفقة جديدة</button></div><select className="admin-input lg:hidden" aria-label="عرض مرحلة المبيعات" value={pipelineStage} onChange={e=>setPipelineStage(e.target.value)}>{pipelineStages.map(([value,label])=><option value={value} key={value}>{label}</option>)}</select><div className="crm-pipeline">{pipelineStages.map(([key,label])=>{const deals=filteredDeals.filter(d=>d.stage===key);return <section className={`crm-pipeline-column ${pipelineStage===key?'':'hidden lg:block'}`} key={key} onDragOver={event=>{if(draggedDeal && canWrite('deal',true)){event.preventDefault();event.dataTransfer.dropEffect='move';}}} onDrop={event=>onDealDrop(event,key)}><div className="crm-section-heading"><h3>{label} <span className="crm-badge">{deals.length}</span></h3><small>{money(deals.reduce((sum,d)=>sum+Number(d.value),0))}</small></div><div className="space-y-3">{deals.map(dealCard)}{!deals.length && <Empty>لا توجد صفقات</Empty>}</div></section>;})}</div></>}
        {tab==='tasks' && <><div className="crm-section-heading"><div className="crm-tabs">{[['open','مفتوحة'],['today','اليوم'],['overdue','متأخرة'],['done','مكتملة'],['all','الكل']].map(([key,label])=><button key={key} type="button" className={taskFilter===key?'is-active':''} onClick={()=>setTaskFilter(key)}>{label}</button>)}</div><button className="admin-button-primary" type="button" disabled={!canWrite('task',false)} onClick={()=>openEditor('task')}>مهمة جديدة</button></div><div className="crm-card-grid">{filteredTasks.map(taskCard)}</div>{!filteredTasks.length && <Empty>لا توجد مهام في هذا العرض.</Empty>}</>}
        {tab==='invoices' && canReadFinance && <><div className="crm-section-heading"><h3>الفواتير والتحصيل — بالجنيه المصري</h3>{canManageFinance && canCreate && <button className="admin-button-primary" type="button" disabled={!canWrite('invoice',false)} onClick={()=>openEditor('invoice')}>فاتورة جديدة</button>}</div><div className="crm-stats"><Stat label="الصفقات المكتسبة" value={money(stats.won)}/><Stat label="محصل من العملاء" value={money(stats.paid)}/><Stat label="متبقي الصفقات المكتسبة" value={money(stats.outstanding)}/><Stat label="فواتير متأخرة" value={data.invoices.filter(i=>i.status==='issued' && i.due_on<today() && data.payments.filter(p=>p.invoice_id===i.id).reduce((sum,p)=>sum+Number(p.amount),0)<i.total).length}/></div><div className="crm-card-grid">{data.invoices.map(invoiceCard)}</div>{!data.invoices.length && <Empty>أنشئ صفقة، ثم أضف فاتورتها. تظهر المدفوعات السابقة داخل ملف العميل.</Empty>}</>}
        {tab==='intake' && canCreate && <CrmIntake clients={data.clients} permissions={permissions} userId={userId} onConverted={async(id)=>{await refresh();openClient(id);}}/>}
        {tab==='reports' && canViewAnalytics && <MarketingAnalyticsPanel userId={userId}/>}
        {tab==='reports' && canViewAnalytics && canReadFinance && (()=>{
          const deals=data.deals.filter(d=>(!reportFrom || d.created_at.slice(0,10)>=reportFrom) && (!reportTo || d.created_at.slice(0,10)<=reportTo));
          const payments=data.payments.filter(p=>(!reportFrom || p.paid_on>=reportFrom) && (!reportTo || p.paid_on<=reportTo));
          const report=summarize(deals,payments);
          return <><div className="crm-filters"><label className="crm-field"><span>من تاريخ</span><input type="date" className="admin-input" value={reportFrom} max={reportTo || undefined} onChange={e=>setReportFrom(e.target.value)}/></label><label className="crm-field"><span>إلى تاريخ</span><input type="date" className="admin-input" value={reportTo} min={reportFrom || undefined} onChange={e=>setReportTo(e.target.value)}/></label><button className="admin-button-secondary" type="button" disabled={!canExport} onClick={()=>void run(async()=>{
          if(!canExport)return;
          const current=await loadCrmExport<Deal>('deals');
          const ids=new Set(deals.map(deal=>deal.id));
          exportCsv('awexen-deals.csv',['الصفقة','العميل','المرحلة','القيمة ج.م','الاحتمالية %','المسؤول','تاريخ الإغلاق','المحصل (كل الفترات)'],current.filter(d=>ids.has(d.id)).map(d=>[d.title,clientName(d.client_id),labelFor(pipelineStages,d.stage),d.value,d.probability,memberName(d.owner_id),d.expected_close ?? '',paidFor(data.payments,d.id)]));
          })}><Download className="h-4 w-4"/>تصدير الصفقات</button></div><p className="text-sm text-white/55">الصفقات حسب تاريخ إنشائها، والتحصيل حسب تاريخ الدفع. جميع القيم بالجنيه المصري.</p><div className="crm-stats"><Stat label="قيمة الفرص" value={money(report.pipeline)}/><Stat label="القيمة المرجحة" value={money(report.weighted)}/><Stat label="نسبة الفوز" value={`${report.winRate}%`}/><Stat label="تحصيل الفترة" value={money(report.paid)}/></div><div className="crm-card-grid"><section className="crm-card"><h3>مراحل المبيعات</h3>{pipelineStages.map(([key,label])=>{const items=deals.filter(d=>d.stage===key);return <div className="crm-report-row" key={key}><span>{label} ({items.length})</span><strong>{money(items.reduce((sum,d)=>sum+Number(d.value),0))}</strong></div>;})}</section><section className="crm-card"><h3>مصادر العملاء</h3>{[...new Set(data.clients.map(c=>c.source || 'غير محدد'))].map(source=><div className="crm-report-row" key={source}><span>{source}</span><strong>{data.clients.filter(c=>(c.source || 'غير محدد')===source).length}</strong></div>)}</section><section className="crm-card"><h3>أداء الفريق</h3>{data.members.map(member=><div className="crm-report-row" key={member.user_id}><span>{member.full_name || member.user_id}</span><span>{deals.filter(d=>d.owner_id===member.user_id).length} صفقة · {data.tasks.filter(t=>t.assignee_id===member.user_id && t.status==='open').length} مهمة مفتوحة</span></div>)}</section></div></>;
        })()}
      </>}
    </>}
    {editor && <CrmEditor key={`${editor.kind}-${editor.id ?? 'new'}-${editor.clientId ?? ''}`} editor={editor} data={data} canAssign={canAssign} stages={pipelineStages} onClose={()=>setEditor(null)} onSave={saveEditor}/>}
    {confirmDialog}
  </div>;
}
