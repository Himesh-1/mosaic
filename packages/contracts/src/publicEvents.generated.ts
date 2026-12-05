// Generated from packages/contracts/openapi.json. Do not edit by hand.

export interface CreatePublicEventRequest {
  title: string;
  short_description?: string | null;
  description?: string | null;
  category?: string | null;
  tags?: string[];
  banner_url?: string | null;
  starts_at: string;
  ends_at: string;
  time_zone: string;
  venue_name?: string | null;
  address?: string | null;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  associated_space_id?: string | null;
  visibility?: "public" | "private";
  registration_policy?: "disabled" | "open" | "approval";
}

export interface UpdatePublicEventRequest {
  title?: string | null;
  short_description?: string | null;
  description?: string | null;
  category?: string | null;
  tags?: string[] | null;
  banner_url?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  time_zone?: string | null;
  venue_name?: string | null;
  address?: string | null;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  associated_space_id?: string | null;
  visibility?: "public" | "private" | null;
  registration_policy?: "disabled" | "open" | "approval" | null;
}

export interface PublicEventResponse {
  id: string;
  slug: string;
  title: string;
  short_description: string | null;
  description: string | null;
  category: string | null;
  tags: string[];
  banner_url?: string | null;
  starts_at: string;
  ends_at: string;
  time_zone: string;
  venue_name: string | null;
  address: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  organizer_name: string;
  status: "upcoming" | "ongoing" | "completed" | "cancelled";
  registration_policy: "disabled" | "open" | "approval";
  registration_open: boolean;
}

export interface OrganizerEventResponse {
  id: string;
  slug: string;
  title: string;
  short_description: string | null;
  description: string | null;
  category: string | null;
  tags: string[];
  banner_url?: string | null;
  starts_at: string;
  ends_at: string;
  time_zone: string;
  venue_name: string | null;
  address: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  organizer_name: string;
  status: "upcoming" | "ongoing" | "completed" | "cancelled";
  registration_policy: "disabled" | "open" | "approval";
  registration_open: boolean;
  visibility: "public" | "private";
  publication_status: "draft" | "published" | "unpublished";
  lifecycle_status: "scheduled" | "cancelled" | "completed";
  associated_space_id: string | null;
}

export interface PublicEventListResponse {
  items: PublicEventResponse[];
  categories: string[];
  total: number;
  limit: number;
  offset: number;
}

export interface OrganizerEventListResponse {
  items: OrganizerEventResponse[];
  total: number;
}

export interface EventRegistrationResponse {
  id: string;
  event_id: string;
  status: "pending" | "registered" | "rejected" | "cancelled";
  created_at: string;
  updated_at: string;
  reviewed_at?: string | null;
  cancelled_at?: string | null;
  associated_space_id?: string | null;
}

export interface OrganizerRegistrationItem {
  id: string;
  attendee_name: string;
  status: "pending" | "registered" | "rejected" | "cancelled";
  created_at: string;
  updated_at: string;
  reviewed_at?: string | null;
  cancelled_at?: string | null;
}

export interface RegistrationCounts {
  pending?: number;
  registered?: number;
  rejected?: number;
  cancelled?: number;
}

export interface OrganizerRegistrationListResponse {
  items: OrganizerRegistrationItem[];
  total: number;
  counts: RegistrationCounts;
  limit: number;
  offset: number;
}

export interface MyRegistrationItem {
  registration: EventRegistrationResponse;
  event: PublicEventResponse;
}

export interface MyRegistrationListResponse {
  items: MyRegistrationItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface CreateTicketTypeRequest {
  name: string;
  description?: string | null;
  price_minor: number;
  currency: "INR";
  quantity_total: number;
  max_per_order?: number;
  max_per_attendee?: number;
  sales_starts_at?: string | null;
  sales_ends_at?: string | null;
  enabled?: boolean;
}

export interface UpdateTicketTypeRequest {
  name?: string | null;
  description?: string | null;
  price_minor?: number | null;
  currency?: "INR" | null;
  quantity_total?: number | null;
  max_per_order?: number | null;
  max_per_attendee?: number | null;
  sales_starts_at?: string | null;
  sales_ends_at?: string | null;
  enabled?: boolean | null;
}

export interface TicketTypeResponse {
  id: string;
  event_id: string;
  name: string;
  description: string | null;
  price_minor: number;
  currency: "INR";
  quantity_total: number;
  available_quantity: number;
  max_per_order: number;
  max_per_attendee: number;
  sales_starts_at: string | null;
  sales_ends_at: string | null;
  enabled: boolean;
  sales_status: "upcoming" | "on_sale" | "sold_out" | "closed" | "disabled";
  payment_available: boolean;
}

export interface TicketTypeListResponse {
  items: TicketTypeResponse[];
}

export interface TicketOrderLineRequest {
  ticket_type_id: string;
  quantity: number;
}

export interface CreateTicketOrderRequest {
  items: TicketOrderLineRequest[];
}

export interface TicketOrderItemResponse {
  ticket_type_id: string;
  ticket_name: string;
  unit_price_minor: number;
  quantity: number;
  line_total_minor: number;
}

export interface IssuedTicketResponse {
  id: string;
  public_reference: string;
  status: "issued" | "used" | "revoked";
  ticket_type_name: string;
  issued_at: string;
  validated_at?: string | null;
  credential: string;
}

export interface TicketOrderResponse {
  id: string;
  public_reference: string;
  event_id: string;
  event_title: string;
  status: "completed" | "pending_payment" | "failed" | "cancelled" | "refunded";
  subtotal_minor: number;
  total_minor: number;
  currency: "INR";
  payment_status?:
    | "created"
    | "pending"
    | "successful"
    | "failed"
    | "cancelled"
    | "refunded"
    | null;
  created_at: string;
  associated_space_id?: string | null;
  items: TicketOrderItemResponse[];
  tickets: IssuedTicketResponse[];
  checkout_url?: string | null;
}

export interface TicketOrderListResponse {
  items: TicketOrderResponse[];
  total: number;
  limit: number;
  offset: number;
}

export interface MyTicketResponse {
  id: string;
  public_reference: string;
  status: "issued" | "used" | "revoked";
  event_id: string;
  event_slug: string;
  event_title: string;
  event_status: "upcoming" | "ongoing" | "completed" | "cancelled";
  starts_at: string;
  ends_at: string;
  time_zone: string;
  venue_name: string | null;
  city: string | null;
  associated_space_id?: string | null;
  ticket_type_id: string;
  ticket_type_name: string;
  order_id: string;
  order_reference: string;
  issued_at: string;
  validated_at: string | null;
  credential: string | null;
}

export interface MyTicketListResponse {
  items: MyTicketResponse[];
  total: number;
  limit: number;
  offset: number;
}

export interface OrganizerTicketItem {
  id: string;
  public_reference: string;
  attendee_name: string;
  ticket_type_name: string;
  status: "issued" | "used" | "revoked";
  issued_at: string;
  validated_at: string | null;
}

export interface OrganizerTicketListResponse {
  items: OrganizerTicketItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface TicketTypeSalesSummary {
  ticket_type: TicketTypeResponse;
  issued: number;
  used: number;
  revoked: number;
}

export interface TicketingSummaryResponse {
  event_id: string;
  orders_completed: number;
  orders_pending_payment: number;
  gross_minor: number;
  currency: "INR";
  ticket_types: TicketTypeSalesSummary[];
}

export interface TicketCredentialRequest {
  credential: string;
}

export interface TicketValidationResponse {
  outcome:
    | "accepted"
    | "already_used"
    | "revoked"
    | "wrong_event"
    | "invalid_token"
    | "event_cancelled";
  message: string;
  ticket_reference?: string | null;
  ticket_type_name?: string | null;
  attendee_name?: string | null;
  validated_at?: string | null;
}

export interface TicketStatusResponse {
  id: string;
  public_reference: string;
  status: "issued" | "used" | "revoked";
  revoked_at?: string | null;
}

export type PublicEventFields = CreatePublicEventRequest;

export type OrganizerPublicEventResponse = OrganizerEventResponse;

export type OrganizerPublicEventListResponse = OrganizerEventListResponse;

export type PublicEventStatus = PublicEventResponse["status"];

export type PublicEventVisibility = OrganizerEventResponse["visibility"];

export type PublicEventPublicationStatus =
  OrganizerEventResponse["publication_status"];

export type EventRegistrationStatus = EventRegistrationResponse["status"];

export interface PublicEventDiscoveryParams {
  q?: string;
  city?: string;
  category?: string;
  starts_after?: string;
  starts_before?: string;
  timeframe?: "upcoming" | "past" | "all";
  limit?: number;
  offset?: number;
}
