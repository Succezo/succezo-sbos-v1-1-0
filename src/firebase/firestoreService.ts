import {
  collection,
  doc,
  addDoc,
  setDoc,
  deleteDoc,
  updateDoc,
  onSnapshot,
  query,
  orderBy,
  where,
  getDoc,
} from 'firebase/firestore';
import { db, auth } from './config';
import { handleFirestoreError, OperationType } from './error';
import { sanitizeTrimmedString } from '../utils/fieldValidation';
import {
  LeadSubmission,
  SiteTemplateConfig,
  ProductItem,
  OrderItem,
  UserRole,
  UserRoleProfile,
  AppointmentItem,
  ProjectTaskItem,
  SupportTicketItem,
  GbpLocationProfile,
  GbpReviewItem,
  OmnichannelSocialPost,
  KeywordAutomationRule,
  SocialInboxThread,
  GrowthChannelConnection,
  TenantBusinessProfile,
  LedgerAccount,
  JournalEntry,
  ExpenseRecord,
  BankStatementTx,
  ProposalContractItem,
  RetainerSchedule,
  ComplianceItem,
  FounderNoteItem,
  CustomerProfile360,
  BlogPost,
  RagResponseFeedbackRecord,
} from '../types';

const INQUIRIES_PATH = 'inquiries';
const SITE_CONFIGS_PATH = 'site_configs';
const USERS_PATH = 'users';
const PRODUCTS_PATH = 'products';
const ORDERS_PATH = 'orders';

// Record inbound client inquiry
export async function submitInquiryToFirestore(
  lead: Omit<LeadSubmission, 'id' | 'submittedAt'>
): Promise<string> {
  try {
    const cleanName = sanitizeTrimmedString(lead.name, 120, 'Client');
    const cleanEmail = sanitizeTrimmedString(lead.email, 150);
    const docRef = await addDoc(collection(db, INQUIRIES_PATH), {
      name: cleanName,
      email: cleanEmail,
      company: sanitizeTrimmedString(lead.company, 120),
      interest: sanitizeTrimmedString(lead.interest, 150),
      budget: sanitizeTrimmedString(lead.budget, 80),
      message: sanitizeTrimmedString(lead.message, 2000),
      templateId: sanitizeTrimmedString(lead.templateId, 50, 'saas'),
      status: 'new',
      createdAt: new Date().toISOString(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, INQUIRIES_PATH);
  }
}

// Subscribe to real-time inquiries (Staff / Admin / Superadmin)
export function subscribeInquiries(
  onUpdate: (leads: LeadSubmission[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  const q = query(collection(db, INQUIRIES_PATH), orderBy('createdAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: LeadSubmission[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: d.name || 'Anonymous',
          email: d.email || '',
          company: d.company || '',
          interest: d.interest || '',
          budget: d.budget || '',
          message: d.message || '',
          templateId: d.templateId || 'saas',
          status: d.status || 'new',
          assignedStaffId: d.assignedStaffId,
          submittedAt: d.createdAt
            ? new Date(d.createdAt).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'Recent',
        };
      });
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, INQUIRIES_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

// Delete inquiry
export async function deleteInquiryFromFirestore(id: string): Promise<void> {
  const path = `${INQUIRIES_PATH}/${id}`;
  try {
    await deleteDoc(doc(db, INQUIRIES_PATH, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Update inquiry status
export async function updateInquiryStatusInFirestore(
  id: string,
  status: 'new' | 'contacted' | 'closed'
): Promise<void> {
  const path = `${INQUIRIES_PATH}/${id}`;
  try {
    await updateDoc(doc(db, INQUIRIES_PATH, id), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Save site configuration
export async function saveSiteConfigToFirestore(
  templateId: string,
  config: SiteTemplateConfig
): Promise<void> {
  const safeTemplateId = sanitizeTrimmedString(templateId, 50, 'saas');
  const path = `${SITE_CONFIGS_PATH}/${safeTemplateId}`;
  try {
    await setDoc(
      doc(db, SITE_CONFIGS_PATH, safeTemplateId),
      {
        templateId: safeTemplateId,
        brandName: sanitizeTrimmedString(config.branding.brandName, 100, 'Enterprise Brand'),
        tagline: sanitizeTrimmedString(config.branding.tagline, 200),
        fontFamily: config.branding.fontFamily,
        accentColor: config.branding.accentColor,
        modelType: config.modelType,
        defaultFinish: config.defaultFinish,
        headline: sanitizeTrimmedString(config.hero.headline, 250, 'Welcome'),
        subheadline: config.hero.subheadline,
        primaryCtaText: config.hero.primaryCtaText,
        secondaryCtaText: config.hero.secondaryCtaText,
        fullConfigJson: JSON.stringify(config),
        updatedAt: new Date().toISOString(),
        updatedBy: auth.currentUser?.uid || 'admin',
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// Subscribe to site configuration
export function subscribeSiteConfig(
  templateId: string,
  onUpdate: (config: SiteTemplateConfig | null) => void,
  onError?: (error: Error) => void
) {
  const path = `${SITE_CONFIGS_PATH}/${templateId}`;
  return onSnapshot(
    doc(db, SITE_CONFIGS_PATH, templateId),
    (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.fullConfigJson) {
          try {
            const parsed = JSON.parse(data.fullConfigJson);
            onUpdate(parsed);
            return;
          } catch {
            // fallback
          }
        }
      }
      onUpdate(null);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

// E-Commerce: Create Order (strictly aligned to isValidOrder firestore.rules whitelist)
export async function createOrderInFirestore(
  order: Omit<OrderItem, 'id' | 'createdAt'>
): Promise<string> {
  try {
    const safeTotal = Number.isFinite(Number(order.total))
      ? Math.max(0, Math.min(1_000_000_000, Number(order.total)))
      : 0;
    const allowedStatus = ['pending', 'paid', 'processing', 'shipped', 'fulfilled', 'cancelled', 'refunded'].includes(
      String(order.status)
    )
      ? order.status
      : 'pending';
    const docPayload: Record<string, any> = {
      orderNumber: sanitizeTrimmedString(order.orderNumber, 60, `ORD-${Date.now().toString(36).toUpperCase()}`),
      clientEmail: sanitizeTrimmedString(order.clientEmail, 150),
      clientName: sanitizeTrimmedString(order.clientName, 120),
      items: Array.isArray(order.items) ? order.items : [],
      total: safeTotal,
      formattedTotal: sanitizeTrimmedString(order.formattedTotal, 60),
      status: allowedStatus,
      paymentMethod: sanitizeTrimmedString(order.paymentMethod, 32, 'wire'),
      shippingAddress: sanitizeTrimmedString(order.shippingAddress, 300),
      createdAt: new Date().toISOString(),
    };
    if (order.shippingPincode) docPayload.shippingPincode = sanitizeTrimmedString(order.shippingPincode, 12);
    if (order.trackingNumber) docPayload.trackingNumber = sanitizeTrimmedString(order.trackingNumber, 64);
    if (order.carrier) docPayload.carrier = sanitizeTrimmedString(order.carrier, 80);
    if (order.awbNumber) docPayload.awbNumber = sanitizeTrimmedString(order.awbNumber, 64);
    if (order.assignedStaffId) docPayload.assignedStaffId = sanitizeTrimmedString(order.assignedStaffId, 128);
    if (order.agencyAttribution) docPayload.agencyAttribution = sanitizeTrimmedString(order.agencyAttribution, 150);
    const docRef = await addDoc(collection(db, ORDERS_PATH), docPayload);
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, ORDERS_PATH);
  }
}

// E-Commerce: Subscribe Orders
export function subscribeOrders(
  onUpdate: (orders: OrderItem[]) => void,
  onError?: (error: Error) => void,
  isStaffRole = true
) {
  if (!auth.currentUser) return () => {};
  const q =
    isStaffRole || !auth.currentUser.email
      ? query(collection(db, ORDERS_PATH), orderBy('createdAt', 'desc'))
      : query(collection(db, ORDERS_PATH), where('clientEmail', '==', auth.currentUser.email));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: OrderItem[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          orderNumber: d.orderNumber || `ORD-${docSnap.id.slice(0, 6).toUpperCase()}`,
          clientEmail: d.clientEmail || '',
          clientName: d.clientName || '',
          items: d.items || [],
          total: d.total || 0,
          formattedTotal: d.formattedTotal || `Rs. ${(d.total || 0).toLocaleString('en-IN')}`,
          status: d.status || 'pending',
          paymentMethod: d.paymentMethod || 'wire',
          shippingAddress: d.shippingAddress,
          assignedStaffId: d.assignedStaffId,
          agencyAttribution: d.agencyAttribution,
          createdAt: d.createdAt
            ? new Date(d.createdAt).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'Recent',
        };
      });
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, ORDERS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

// E-Commerce: Update Order Status
export async function updateOrderStatusInFirestore(
  orderId: string,
  status: OrderItem['status']
): Promise<void> {
  const path = `${ORDERS_PATH}/${orderId}`;
  try {
    await updateDoc(doc(db, ORDERS_PATH, orderId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// E-Commerce: Save Product
export async function saveProductToFirestore(product: ProductItem): Promise<void> {
  const path = `${PRODUCTS_PATH}/${product.id}`;
  try {
    const sanitizedProduct: ProductItem = {
      ...product,
      title: sanitizeTrimmedString(product.title, 150, 'Catalog Item'),
      category: sanitizeTrimmedString(product.category, 60, 'General'),
      sku: sanitizeTrimmedString(product.sku, 60, product.id.slice(0, 60)),
      price: Number.isFinite(Number(product.price)) ? Math.max(0, Number(product.price)) : 0,
    };
    await setDoc(doc(db, PRODUCTS_PATH, product.id), sanitizedProduct, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// E-Commerce: Subscribe Products
export function subscribeProducts(
  onUpdate: (products: ProductItem[]) => void,
  onError?: (error: Error) => void
) {
  return onSnapshot(
    collection(db, PRODUCTS_PATH),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, PRODUCTS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

// Upsert User Profile cleanly without overwriting immutable role or createdAt
export async function upsertUserProfile(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  role?: UserRole;
  agencyName?: string;
}): Promise<void> {
  const path = `${USERS_PATH}/${user.uid}`;
  const docRef = doc(db, USERS_PATH, user.uid);

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
        photoURL: user.photoURL || '',
        role: 'client',
        agencyName: user.agencyName || '',
        createdAt: new Date().toISOString(),
      });
    } else {
      await updateDoc(docRef, {
        displayName: user.displayName || '',
        photoURL: user.photoURL || '',
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// Read existing user role safely from Firestore
export async function fetchUserRoleFromFirestore(uid: string, email: string | null): Promise<UserRole> {
  try {
    const snap = await getDoc(doc(db, USERS_PATH, uid));
    if (snap.exists()) {
      const role = snap.data()?.role as UserRole | undefined;
      if (role) return role;
    }
  } catch {
    // fallback to client if doc cannot be read
  }
  return 'client';
}

// Subscribe Users (Superadmin & Admin)
export function subscribeUsers(
  onUpdate: (users: UserRoleProfile[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  return onSnapshot(
    collection(db, USERS_PATH),
    (snapshot) => {
      const items: UserRoleProfile[] = snapshot.docs.map((d) => ({
        uid: d.id,
        ...(d.data() as any),
      }));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, USERS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

// ----------------------------------------------------------------------
// Business OS Operations Firestore Subscriptions & Mutations
// ----------------------------------------------------------------------

const APPOINTMENTS_PATH = 'appointments';
const TASKS_PATH = 'tasks';
const SUPPORT_TICKETS_PATH = 'support_tickets';

export async function saveAppointmentToFirestore(apt: AppointmentItem): Promise<void> {
  const path = `${APPOINTMENTS_PATH}/${apt.id}`;
  try {
    await setDoc(doc(db, APPOINTMENTS_PATH, apt.id), apt, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeAppointments(
  onUpdate: (appointments: AppointmentItem[]) => void,
  onError?: (error: Error) => void,
  isStaffRole = true
) {
  if (!auth.currentUser) return () => {};
  const sourceQuery =
    isStaffRole || !auth.currentUser.email
      ? collection(db, APPOINTMENTS_PATH)
      : query(collection(db, APPOINTMENTS_PATH), where('customerEmail', '==', auth.currentUser.email));

  return onSnapshot(
    sourceQuery,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, APPOINTMENTS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

export async function saveTaskToFirestore(task: ProjectTaskItem): Promise<void> {
  const path = `${TASKS_PATH}/${task.id}`;
  try {
    await setDoc(doc(db, TASKS_PATH, task.id), task, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeTasks(
  onUpdate: (tasks: ProjectTaskItem[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  return onSnapshot(
    collection(db, TASKS_PATH),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, TASKS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

export async function saveSupportTicketToFirestore(ticket: SupportTicketItem): Promise<void> {
  const path = `${SUPPORT_TICKETS_PATH}/${ticket.id}`;
  try {
    await setDoc(doc(db, SUPPORT_TICKETS_PATH, ticket.id), ticket, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeSupportTickets(
  onUpdate: (tickets: SupportTicketItem[]) => void,
  onError?: (error: Error) => void,
  isStaffRole = true
) {
  if (!auth.currentUser) return () => {};
  const sourceQuery =
    isStaffRole || !auth.currentUser.email
      ? collection(db, SUPPORT_TICKETS_PATH)
      : query(collection(db, SUPPORT_TICKETS_PATH), where('customerEmail', '==', auth.currentUser.email));

  return onSnapshot(
    sourceQuery,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, SUPPORT_TICKETS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

const RAG_FEEDBACK_PATH = 'rag_feedback';

/**
 * Persists support staff thumbs up/down feedback on RAG answers to Firestore
 * for future retrieval calibration and AI response fine-tuning.
 */
export async function saveRagFeedbackToFirestore(
  feedback: Omit<RagResponseFeedbackRecord, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
): Promise<string> {
  const safeId =
    feedback.id && /^[a-zA-Z0-9_-]{3,128}$/.test(feedback.id)
      ? feedback.id
      : `ragfb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `${RAG_FEEDBACK_PATH}/${safeId}`;
  const currentUid = auth.currentUser?.uid;
  const currentEmail = auth.currentUser?.email || feedback.createdByEmail || '';

  const payload: RagResponseFeedbackRecord = {
    id: safeId,
    tenantId: String(feedback.tenantId || 'default-workspace').slice(0, 64),
    ...(feedback.responseId ? { responseId: String(feedback.responseId).slice(0, 128) } : {}),
    ...(feedback.ticketId ? { ticketId: String(feedback.ticketId).slice(0, 128) } : {}),
    ...(feedback.ticketSubject ? { ticketSubject: String(feedback.ticketSubject).slice(0, 240) } : {}),
    query: String(feedback.query || 'Support context query').slice(0, 500),
    answerText: String(feedback.answerText || 'Verified answer').slice(0, 4000),
    sourceDocumentTitle: String(feedback.sourceDocumentTitle || 'Business Knowledge Base').slice(0, 200),
    confidenceScore: Math.max(0, Math.min(100, Math.round(Number(feedback.confidenceScore) || 0))),
    vote: feedback.vote === 'down' ? 'down' : 'up',
    ...(feedback.comment ? { comment: String(feedback.comment).slice(0, 500) } : {}),
    ...(Array.isArray(feedback.citations)
      ? {
          citations: feedback.citations.slice(0, 10).map((c) => ({
            chunkId: String(c.chunkId || '').slice(0, 128),
            documentId: String(c.documentId || '').slice(0, 128),
            documentTitle: String(c.documentTitle || '').slice(0, 200),
            score: Number(c.score || 0),
          })),
        }
      : {}),
    engineUsed: feedback.engineUsed === 'sql_fts' ? 'sql_fts' : 'pgvector',
    ...(currentUid ? { createdByUid: currentUid } : {}),
    ...(currentEmail ? { createdByEmail: String(currentEmail).slice(0, 150) } : {}),
    createdAt: String(feedback.createdAt || new Date().toISOString()).slice(0, 64),
  };

  try {
    await setDoc(doc(db, RAG_FEEDBACK_PATH, safeId), payload);
    return safeId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeRagFeedback(
  tenantId: string,
  onUpdate: (items: RagResponseFeedbackRecord[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  const q = query(collection(db, RAG_FEEDBACK_PATH), where('tenantId', '==', tenantId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as any),
      })) as RagResponseFeedbackRecord[];
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, RAG_FEEDBACK_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

// ----------------------------------------------------------------------
// Growth Studio Firestore Persistence & Real-Time Subscriptions
// ----------------------------------------------------------------------
const GBP_LOCATIONS_PATH = 'gbp_locations';
const GBP_REVIEWS_PATH = 'gbp_reviews';
const GROWTH_SOCIAL_POSTS_PATH = 'growth_social_posts';
const KEYWORD_RULES_PATH = 'keyword_rules';
const SOCIAL_INBOX_PATH = 'social_inbox';
const GROWTH_CHANNELS_PATH = 'growth_channels';

export async function saveGbpLocationToFirestore(location: GbpLocationProfile): Promise<void> {
  const path = `${GBP_LOCATIONS_PATH}/${location.id}`;
  try {
    await setDoc(doc(db, GBP_LOCATIONS_PATH, location.id), location, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteGbpLocationFromFirestore(locationId: string): Promise<void> {
  const path = `${GBP_LOCATIONS_PATH}/${locationId}`;
  try {
    await deleteDoc(doc(db, GBP_LOCATIONS_PATH, locationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeGbpLocations(
  onUpdate: (locations: GbpLocationProfile[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  return onSnapshot(
    collection(db, GBP_LOCATIONS_PATH),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, GBP_LOCATIONS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

export async function saveGbpReviewToFirestore(review: GbpReviewItem): Promise<void> {
  const path = `${GBP_REVIEWS_PATH}/${review.id}`;
  try {
    await setDoc(doc(db, GBP_REVIEWS_PATH, review.id), review, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeGbpReviews(
  onUpdate: (reviews: GbpReviewItem[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  return onSnapshot(
    collection(db, GBP_REVIEWS_PATH),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, GBP_REVIEWS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

export async function saveGrowthSocialPostToFirestore(post: OmnichannelSocialPost): Promise<void> {
  const path = `${GROWTH_SOCIAL_POSTS_PATH}/${post.id}`;
  try {
    await setDoc(doc(db, GROWTH_SOCIAL_POSTS_PATH, post.id), post, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteGrowthSocialPostFromFirestore(postId: string): Promise<void> {
  const path = `${GROWTH_SOCIAL_POSTS_PATH}/${postId}`;
  try {
    await deleteDoc(doc(db, GROWTH_SOCIAL_POSTS_PATH, postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeGrowthSocialPosts(
  onUpdate: (posts: OmnichannelSocialPost[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  return onSnapshot(
    collection(db, GROWTH_SOCIAL_POSTS_PATH),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, GROWTH_SOCIAL_POSTS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

export async function saveKeywordRuleToFirestore(rule: KeywordAutomationRule): Promise<void> {
  const path = `${KEYWORD_RULES_PATH}/${rule.id}`;
  try {
    await setDoc(doc(db, KEYWORD_RULES_PATH, rule.id), rule, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteKeywordRuleFromFirestore(ruleId: string): Promise<void> {
  const path = `${KEYWORD_RULES_PATH}/${ruleId}`;
  try {
    await deleteDoc(doc(db, KEYWORD_RULES_PATH, ruleId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeKeywordRules(
  onUpdate: (rules: KeywordAutomationRule[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  return onSnapshot(
    collection(db, KEYWORD_RULES_PATH),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, KEYWORD_RULES_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

export async function saveSocialInboxThreadToFirestore(thread: SocialInboxThread): Promise<void> {
  const path = `${SOCIAL_INBOX_PATH}/${thread.id}`;
  try {
    await setDoc(doc(db, SOCIAL_INBOX_PATH, thread.id), thread, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeSocialInbox(
  onUpdate: (threads: SocialInboxThread[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  return onSnapshot(
    collection(db, SOCIAL_INBOX_PATH),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, SOCIAL_INBOX_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

export async function saveGrowthChannelToFirestore(channel: GrowthChannelConnection): Promise<void> {
  const path = `${GROWTH_CHANNELS_PATH}/${channel.id}`;
  try {
    await setDoc(doc(db, GROWTH_CHANNELS_PATH, channel.id), channel, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeGrowthChannels(
  onUpdate: (channels: GrowthChannelConnection[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  return onSnapshot(
    collection(db, GROWTH_CHANNELS_PATH),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, GROWTH_CHANNELS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

// ----------------------------------------------------------------------
// Succezo Business OS: Accounting, Proposals, Compliance, Founder Cockpit
// ----------------------------------------------------------------------
const TENANTS_PATH = 'tenants';
const LEDGER_ACCOUNTS_PATH = 'ledger_accounts';
const LEDGER_ENTRIES_PATH = 'ledger_entries';
const EXPENSES_PATH = 'expenses';
const BANK_TX_PATH = 'bank_transactions';
const PROPOSALS_PATH = 'proposals_contracts';
const RETAINERS_PATH = 'retainer_schedules';
const COMPLIANCE_PATH = 'compliance_items';
const FOUNDER_NOTES_PATH = 'founder_notes';

function subscribeTenantCollection<T>(
  collectionPath: string,
  tenantId: string,
  onUpdate: (items: T[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  const q = query(collection(db, collectionPath), where('tenantId', '==', tenantId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as T[];
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, collectionPath);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

export async function saveTenantProfileToFirestore(profile: TenantBusinessProfile): Promise<void> {
  const path = `${TENANTS_PATH}/${profile.id}`;
  try {
    await setDoc(doc(db, TENANTS_PATH, profile.id), profile, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeTenantProfile(
  tenantId: string,
  onUpdate: (profile: TenantBusinessProfile | null) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  const path = `${TENANTS_PATH}/${tenantId}`;
  return onSnapshot(
    doc(db, TENANTS_PATH, tenantId),
    (snap) => {
      if (snap.exists()) {
        onUpdate({ id: snap.id, ...(snap.data() as any) });
      } else {
        onUpdate(null);
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

export async function saveLedgerAccountToFirestore(account: LedgerAccount): Promise<void> {
  const path = `${LEDGER_ACCOUNTS_PATH}/${account.id}`;
  try {
    await setDoc(doc(db, LEDGER_ACCOUNTS_PATH, account.id), account, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeLedgerAccounts(
  tenantId: string,
  onUpdate: (accounts: LedgerAccount[]) => void,
  onError?: (error: Error) => void
) {
  return subscribeTenantCollection<LedgerAccount>(LEDGER_ACCOUNTS_PATH, tenantId, onUpdate, onError);
}

export async function saveJournalEntryToFirestore(entry: JournalEntry): Promise<void> {
  const path = `${LEDGER_ENTRIES_PATH}/${entry.id}`;
  try {
    await setDoc(doc(db, LEDGER_ENTRIES_PATH, entry.id), entry);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markJournalReversedInFirestore(
  entryId: string,
  reversedEntryId: string
): Promise<void> {
  const path = `${LEDGER_ENTRIES_PATH}/${entryId}`;
  try {
    await updateDoc(doc(db, LEDGER_ENTRIES_PATH, entryId), {
      status: 'reversed',
      reversedEntryId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeJournalEntries(
  tenantId: string,
  onUpdate: (entries: JournalEntry[]) => void,
  onError?: (error: Error) => void
) {
  return subscribeTenantCollection<JournalEntry>(LEDGER_ENTRIES_PATH, tenantId, onUpdate, onError);
}

export async function saveExpenseToFirestore(expense: ExpenseRecord): Promise<void> {
  const path = `${EXPENSES_PATH}/${expense.id}`;
  try {
    await setDoc(doc(db, EXPENSES_PATH, expense.id), expense, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeExpenses(
  tenantId: string,
  onUpdate: (expenses: ExpenseRecord[]) => void,
  onError?: (error: Error) => void
) {
  return subscribeTenantCollection<ExpenseRecord>(EXPENSES_PATH, tenantId, onUpdate, onError);
}

export async function saveBankTransactionToFirestore(tx: BankStatementTx): Promise<void> {
  const path = `${BANK_TX_PATH}/${tx.id}`;
  try {
    await setDoc(doc(db, BANK_TX_PATH, tx.id), tx, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeBankTransactions(
  tenantId: string,
  onUpdate: (txs: BankStatementTx[]) => void,
  onError?: (error: Error) => void
) {
  return subscribeTenantCollection<BankStatementTx>(BANK_TX_PATH, tenantId, onUpdate, onError);
}

export async function saveProposalContractToFirestore(docItem: ProposalContractItem): Promise<void> {
  const path = `${PROPOSALS_PATH}/${docItem.id}`;
  try {
    await setDoc(doc(db, PROPOSALS_PATH, docItem.id), docItem, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeProposalsContracts(
  tenantId: string,
  onUpdate: (docs: ProposalContractItem[]) => void,
  onError?: (error: Error) => void
) {
  return subscribeTenantCollection<ProposalContractItem>(PROPOSALS_PATH, tenantId, onUpdate, onError);
}

export async function saveRetainerScheduleToFirestore(item: RetainerSchedule): Promise<void> {
  const path = `${RETAINERS_PATH}/${item.id}`;
  try {
    await setDoc(doc(db, RETAINERS_PATH, item.id), item, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeRetainerSchedules(
  tenantId: string,
  onUpdate: (items: RetainerSchedule[]) => void,
  onError?: (error: Error) => void
) {
  return subscribeTenantCollection<RetainerSchedule>(RETAINERS_PATH, tenantId, onUpdate, onError);
}

export async function saveComplianceItemToFirestore(item: ComplianceItem): Promise<void> {
  const path = `${COMPLIANCE_PATH}/${item.id}`;
  try {
    await setDoc(doc(db, COMPLIANCE_PATH, item.id), item, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeComplianceItems(
  tenantId: string,
  onUpdate: (items: ComplianceItem[]) => void,
  onError?: (error: Error) => void
) {
  return subscribeTenantCollection<ComplianceItem>(COMPLIANCE_PATH, tenantId, onUpdate, onError);
}

export async function saveFounderNoteToFirestore(item: FounderNoteItem): Promise<void> {
  const path = `${FOUNDER_NOTES_PATH}/${item.id}`;
  try {
    await setDoc(doc(db, FOUNDER_NOTES_PATH, item.id), item, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteFounderNoteFromFirestore(noteId: string): Promise<void> {
  const path = `${FOUNDER_NOTES_PATH}/${noteId}`;
  try {
    await deleteDoc(doc(db, FOUNDER_NOTES_PATH, noteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeFounderNotes(
  tenantId: string,
  onUpdate: (items: FounderNoteItem[]) => void,
  onError?: (error: Error) => void
) {
  return subscribeTenantCollection<FounderNoteItem>(FOUNDER_NOTES_PATH, tenantId, onUpdate, onError);
}

// CRM 360 Customers & Notes Persistence
const CUSTOMERS_PATH = 'customers';
const BLOG_POSTS_PATH = 'blog_posts';

export async function saveCustomerToFirestore(
  customer: CustomerProfile360,
  tenantId?: string
): Promise<void> {
  const path = `${CUSTOMERS_PATH}/${customer.id}`;
  try {
    await setDoc(
      doc(db, CUSTOMERS_PATH, customer.id),
      tenantId ? { ...customer, tenantId } : customer,
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCustomerFromFirestore(customerId: string): Promise<void> {
  const path = `${CUSTOMERS_PATH}/${customerId}`;
  try {
    await deleteDoc(doc(db, CUSTOMERS_PATH, customerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeCustomers(
  tenantId: string,
  onUpdate: (customers: CustomerProfile360[]) => void,
  onError?: (error: Error) => void
) {
  if (!auth.currentUser) return () => {};
  const q = query(collection(db, CUSTOMERS_PATH), where('tenantId', '==', tenantId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as CustomerProfile360[];
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, CUSTOMERS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

// Editorial Blog Posts Persistence
export async function saveBlogPostToFirestore(post: BlogPost): Promise<void> {
  const path = `${BLOG_POSTS_PATH}/${post.id}`;
  try {
    await setDoc(doc(db, BLOG_POSTS_PATH, post.id), post, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteBlogPostFromFirestore(postId: string): Promise<void> {
  const path = `${BLOG_POSTS_PATH}/${postId}`;
  try {
    await deleteDoc(doc(db, BLOG_POSTS_PATH, postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeBlogPosts(
  onUpdate: (posts: BlogPost[]) => void,
  onError?: (error: Error) => void
) {
  return onSnapshot(
    collection(db, BLOG_POSTS_PATH),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as BlogPost[];
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, BLOG_POSTS_PATH);
      } catch (processedErr) {
        if (onError) onError(processedErr as Error);
      }
    }
  );
}

// Generic Offline Outbox Replay Helpers
export async function upsertDocumentByPath(
  collectionPath: string,
  docId: string,
  payload: Record<string, any>
): Promise<void> {
  const fullPath = `${collectionPath}/${docId}`;
  try {
    await setDoc(doc(db, collectionPath, docId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, fullPath);
  }
}

export async function updateDocumentByPath(
  collectionPath: string,
  docId: string,
  payload: Record<string, any>
): Promise<void> {
  const fullPath = `${collectionPath}/${docId}`;
  try {
    await updateDoc(doc(db, collectionPath, docId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, fullPath);
  }
}

export async function deleteDocumentByPath(collectionPath: string, docId: string): Promise<void> {
  const fullPath = `${collectionPath}/${docId}`;
  try {
    await deleteDoc(doc(db, collectionPath, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, fullPath);
  }
}
