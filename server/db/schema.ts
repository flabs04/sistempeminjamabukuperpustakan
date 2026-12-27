/** Mirrors context/SCHEMA.md. Change both together, then run `pnpm db:generate`. */
import { pgTable, unique, text, boolean, timestamp, index, foreignKey, check, smallint, integer, time, date, uuid, uniqueIndex, bigint, jsonb, primaryKey, pgSequence, pgEnum } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const conversationMode = pgEnum("conversation_mode", ['bot', 'human'])
export const copyCondition = pgEnum("copy_condition", ['good', 'fair', 'damaged'])
export const copyStatus = pgEnum("copy_status", ['available', 'on_loan', 'on_hold', 'maintenance', 'lost', 'withdrawn'])
export const fineReason = pgEnum("fine_reason", ['late', 'damaged', 'lost'])
export const fineStatus = pgEnum("fine_status", ['unpaid', 'paid', 'waived'])
export const loanStatus = pgEnum("loan_status", ['active', 'returned', 'lost'])
export const memberStatus = pgEnum("member_status", ['active', 'suspended', 'inactive'])
export const messageDirection = pgEnum("message_direction", ['in', 'out'])
export const messageSource = pgEnum("message_source", ['member', 'staff', 'bot', 'system'])
export const messageStatus = pgEnum("message_status", ['received', 'queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'cancelled'])
export const opnameStatus = pgEnum("opname_status", ['open', 'closed'])
export const paymentMethod = pgEnum("payment_method", ['cash', 'transfer', 'qris'])
export const reservationStatus = pgEnum("reservation_status", ['waiting', 'ready', 'fulfilled', 'expired', 'cancelled'])
export const userRole = pgEnum("user_role", ['admin', 'librarian', 'viewer'])
export const waState = pgEnum("wa_state", ['disconnected', 'pairing', 'connected', 'logged_out'])

export const memberCodeSeq = pgSequence("member_code_seq")
export const copyBarcodeSeq = pgSequence("copy_barcode_seq")

export const user = pgTable("user", {
	id: text().primaryKey().notNull(),
	name: text().notNull(),
	email: text().notNull(),
	emailVerified: boolean("email_verified").default(false).notNull(),
	image: text(),
	role: userRole().default('viewer').notNull(),
	isActive: boolean("is_active").default(true).notNull(),
	lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true }),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
	unique("user_email_key").on(table.email),
]);

export const session = pgTable("session", {
	id: text().primaryKey().notNull(),
	userId: text("user_id").notNull(),
	token: text().notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
	ipAddress: text("ip_address"),
	userAgent: text("user_agent"),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
	index("session_user_idx").using("btree", table.userId),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "session_user_id_fkey"
		}).onDelete("cascade"),
	unique("session_token_key").on(table.token),
]);

export const account = pgTable("account", {
	id: text().primaryKey().notNull(),
	userId: text("user_id").notNull(),
	accountId: text("account_id").notNull(),
	providerId: text("provider_id").notNull(),
	accessToken: text("access_token"),
	refreshToken: text("refresh_token"),
	idToken: text("id_token"),
	accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
	refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
	scope: text(),
	password: text(),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "account_user_id_fkey"
		}).onDelete("cascade"),
	unique("account_provider_id_account_id_key").on(table.providerId, table.accountId),
]);

export const verification = pgTable("verification", {
	id: text().primaryKey().notNull(),
	identifier: text().notNull(),
	value: text().notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
});

export const librarySettings = pgTable("library_settings", {
	id: smallint().default(1).primaryKey().notNull(),
	name: text().notNull(),
	address: text(),
	phone: text(),
	closedWeekdays: smallint("closed_weekdays").array().default([0]).notNull(),
	maxUnpaidFine: integer("max_unpaid_fine").default(20000).notNull(),
	holdDays: smallint("hold_days").default(2).notNull(),
	reminderDaysBefore: smallint("reminder_days_before").default(1).notNull(),
	waSendStart: time("wa_send_start").default('08:00:00').notNull(),
	waSendEnd: time("wa_send_end").default('17:00:00').notNull(),
	waDailyLimit: smallint("wa_daily_limit").default(100).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
	check("library_settings_id_check", sql`id = 1`),
	check("library_settings_max_unpaid_fine_check", sql`max_unpaid_fine >= 0`),
	check("library_settings_hold_days_check", sql`hold_days > 0`),
	check("library_settings_reminder_days_before_check", sql`reminder_days_before >= 0`),
	check("library_settings_wa_daily_limit_check", sql`wa_daily_limit >= 0`),
	check("library_settings_check", sql`wa_send_start < wa_send_end`),
]);

export const holiday = pgTable("holiday", {
	date: date().primaryKey().notNull(),
	name: text().notNull(),
});

export const memberType = pgTable("member_type", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: text().notNull(),
	loanLimit: smallint("loan_limit").notNull(),
	loanDays: smallint("loan_days").notNull(),
	maxRenewals: smallint("max_renewals").default(1).notNull(),
	dailyFine: integer("daily_fine").default(0).notNull(),
	maxFine: integer("max_fine"),
}, (table) => [
	unique("member_type_name_key").on(table.name),
	check("member_type_loan_limit_check", sql`loan_limit > 0`),
	check("member_type_loan_days_check", sql`loan_days > 0`),
	check("member_type_max_renewals_check", sql`max_renewals >= 0`),
	check("member_type_daily_fine_check", sql`daily_fine >= 0`),
	check("member_type_max_fine_check", sql`max_fine >= 0`),
]);

export const member = pgTable("member", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: text().default(sql`('AG'::text || lpad((nextval('member_code_seq'::regclass))::text, 6, '0'::text))`).notNull(),
	memberTypeId: uuid("member_type_id").notNull(),
	name: text().notNull(),
	identityNumber: text("identity_number"),
	classOrUnit: text("class_or_unit"),
	email: text(),
	phone: text(),
	address: text(),
	photoPath: text("photo_path"),
	status: memberStatus().default('active').notNull(),
	expiresOn: date("expires_on"),
	waOptInAt: timestamp("wa_opt_in_at", { withTimezone: true }),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
	index("member_name_trgm").using("gin", table.name.op("gin_trgm_ops")),
	foreignKey({
			columns: [table.memberTypeId],
			foreignColumns: [memberType.id],
			name: "member_member_type_id_fkey"
		}),
	unique("member_code_key").on(table.code),
	unique("member_identity_number_key").on(table.identityNumber),
	unique("member_phone_key").on(table.phone),
	check("member_phone_check", sql`phone ~ '^62[0-9]{8,13}$'::text`),
]);

export const author = pgTable("author", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: text().notNull(),
}, (table) => [
	unique("author_name_key").on(table.name),
]);

export const shelf = pgTable("shelf", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: text().notNull(),
	location: text(),
}, (table) => [
	unique("shelf_code_key").on(table.code),
]);

export const category = pgTable("category", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: text().notNull(),
	ddcCode: text("ddc_code"),
}, (table) => [
	unique("category_name_key").on(table.name),
]);

export const book = pgTable("book", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	isbn13: text(),
	title: text().notNull(),
	subtitle: text(),
	categoryId: uuid("category_id"),
	publisherId: uuid("publisher_id"),
	publishYear: smallint("publish_year"),
	edition: text(),
	language: text().default('id').notNull(),
	pageCount: integer("page_count"),
	callNumber: text("call_number"),
	synopsis: text(),
	coverPath: text("cover_path"),
	archivedAt: timestamp("archived_at", { withTimezone: true }),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
	index("book_category_idx").using("btree", table.categoryId),
	index("book_title_trgm").using("gin", table.title.op("gin_trgm_ops")),
	foreignKey({
			columns: [table.categoryId],
			foreignColumns: [category.id],
			name: "book_category_id_fkey"
		}),
	foreignKey({
			columns: [table.publisherId],
			foreignColumns: [publisher.id],
			name: "book_publisher_id_fkey"
		}),
	unique("book_isbn13_key").on(table.isbn13),
	check("book_isbn13_check", sql`isbn13 ~ '^97[89][0-9]{10}$'::text`),
	check("book_publish_year_check", sql`(publish_year >= 1000) AND (publish_year <= 2100)`),
	check("book_page_count_check", sql`page_count > 0`),
]);

export const publisher = pgTable("publisher", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: text().notNull(),
}, (table) => [
	unique("publisher_name_key").on(table.name),
]);

export const bookCopy = pgTable("book_copy", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	bookId: uuid("book_id").notNull(),
	barcode: text().default(sql`('BK'::text || lpad((nextval('copy_barcode_seq'::regclass))::text, 6, '0'::text))`).notNull(),
	shelfId: uuid("shelf_id"),
	status: copyStatus().default('available').notNull(),
	condition: copyCondition().default('good').notNull(),
	price: integer(),
	acquiredOn: date("acquired_on"),
	notes: text(),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
	index("book_copy_book_idx").using("btree", table.bookId, table.status),
	foreignKey({
			columns: [table.bookId],
			foreignColumns: [book.id],
			name: "book_copy_book_id_fkey"
		}),
	foreignKey({
			columns: [table.shelfId],
			foreignColumns: [shelf.id],
			name: "book_copy_shelf_id_fkey"
		}),
	unique("book_copy_id_book_id_key").on(table.id, table.bookId),
	unique("book_copy_barcode_key").on(table.barcode),
	check("book_copy_price_check", sql`price >= 0`),
]);

export const loan = pgTable("loan", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	checkoutId: uuid("checkout_id").notNull(),
	memberId: uuid("member_id").notNull(),
	copyId: uuid("copy_id").notNull(),
	status: loanStatus().default('active').notNull(),
	loanedAt: timestamp("loaned_at", { withTimezone: true }).defaultNow().notNull(),
	dueOn: date("due_on").notNull(),
	returnedAt: timestamp("returned_at", { withTimezone: true }),
	renewalCount: smallint("renewal_count").default(0).notNull(),
	dailyFine: integer("daily_fine").notNull(),
	maxFine: integer("max_fine"),
	loanedBy: text("loaned_by").notNull(),
	returnedBy: text("returned_by"),
}, (table) => [
	index("loan_loaned_at_idx").on(table.loanedAt),
	index("loan_returned_at_idx").on(table.returnedAt),
	index("loan_due_idx").using("btree", table.dueOn).where(sql`(status = 'active'::loan_status)`),
	index("loan_member_idx").using("btree", table.memberId, table.status),
	uniqueIndex("loan_one_active_per_copy").using("btree", table.copyId).where(sql`(status = 'active'::loan_status)`),
	foreignKey({
			columns: [table.copyId],
			foreignColumns: [bookCopy.id],
			name: "loan_copy_id_fkey"
		}),
	foreignKey({
			columns: [table.loanedBy],
			foreignColumns: [user.id],
			name: "loan_loaned_by_fkey"
		}),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [member.id],
			name: "loan_member_id_fkey"
		}),
	foreignKey({
			columns: [table.returnedBy],
			foreignColumns: [user.id],
			name: "loan_returned_by_fkey"
		}),
	unique("loan_checkout_id_copy_id_key").on(table.checkoutId, table.copyId),
	check("loan_renewal_count_check", sql`renewal_count >= 0`),
	check("loan_daily_fine_check", sql`daily_fine >= 0`),
	check("loan_max_fine_check", sql`max_fine >= 0`),
	check("loan_check", sql`(status = 'returned'::loan_status) = (returned_at IS NOT NULL)`),
]);

export const reservation = pgTable("reservation", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	bookId: uuid("book_id").notNull(),
	memberId: uuid("member_id").notNull(),
	copyId: uuid("copy_id"),
	status: reservationStatus().default('waiting').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	expiresOn: date("expires_on"),
	closedAt: timestamp("closed_at", { withTimezone: true }),
}, (table) => [
	uniqueIndex("reservation_one_hold").using("btree", table.copyId).where(sql`(status = 'ready'::reservation_status)`),
	uniqueIndex("reservation_one_open").using("btree", table.bookId, table.memberId).where(sql`(status = ANY (ARRAY['waiting'::reservation_status, 'ready'::reservation_status]))`),
	index("reservation_queue_idx").using("btree", table.bookId, table.createdAt).where(sql`(status = 'waiting'::reservation_status)`),
	foreignKey({
			columns: [table.bookId],
			foreignColumns: [book.id],
			name: "reservation_book_id_fkey"
		}),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [member.id],
			name: "reservation_member_id_fkey"
		}),
	foreignKey({
			columns: [table.copyId, table.bookId],
			foreignColumns: [bookCopy.id, bookCopy.bookId],
			name: "reservation_copy_id_book_id_fkey"
		}),
	check("reservation_check", sql`(status <> 'ready'::reservation_status) OR ((copy_id IS NOT NULL) AND (expires_on IS NOT NULL))`),
]);

export const waStatus = pgTable("wa_status", {
	id: smallint().default(1).primaryKey().notNull(),
	state: waState().default('disconnected').notNull(),
	shouldConnect: boolean("should_connect").default(false).notNull(),
	sendingPaused: boolean("sending_paused").default(false).notNull(),
	phone: text(),
	qr: text(),
	qrExpiresAt: timestamp("qr_expires_at", { withTimezone: true }),
	heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
	lastError: text("last_error"),
	updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, (table) => [
	check("wa_status_id_check", sql`id = 1`),
]);

export const fine = pgTable("fine", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	loanId: uuid("loan_id").notNull(),
	memberId: uuid("member_id").notNull(),
	reason: fineReason().notNull(),
	amount: integer().notNull(),
	lateDays: smallint("late_days"),
	status: fineStatus().default('unpaid').notNull(),
	waivedBy: text("waived_by"),
	waivedReason: text("waived_reason"),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
	index("fine_unpaid_idx").using("btree", table.memberId).where(sql`(status = 'unpaid'::fine_status)`),
	foreignKey({
			columns: [table.loanId],
			foreignColumns: [loan.id],
			name: "fine_loan_id_fkey"
		}),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [member.id],
			name: "fine_member_id_fkey"
		}),
	foreignKey({
			columns: [table.waivedBy],
			foreignColumns: [user.id],
			name: "fine_waived_by_fkey"
		}),
	unique("fine_loan_id_reason_key").on(table.loanId, table.reason),
	check("fine_amount_check", sql`amount > 0`),
	check("fine_late_days_check", sql`late_days > 0`),
	check("fine_check", sql`(status <> 'waived'::fine_status) OR ((waived_by IS NOT NULL) AND (waived_reason IS NOT NULL))`),
]);

export const finePayment = pgTable("fine_payment", {
	id: uuid().primaryKey().notNull(),
	fineId: uuid("fine_id").notNull(),
	amount: integer().notNull(),
	method: paymentMethod().notNull(),
	note: text(),
	receivedBy: text("received_by").notNull(),
	paidAt: timestamp("paid_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
	index("fine_payment_fine_idx").using("btree", table.fineId),
	foreignKey({
			columns: [table.fineId],
			foreignColumns: [fine.id],
			name: "fine_payment_fine_id_fkey"
		}),
	foreignKey({
			columns: [table.receivedBy],
			foreignColumns: [user.id],
			name: "fine_payment_received_by_fkey"
		}),
	check("fine_payment_amount_check", sql`amount <> 0`),
	check("fine_payment_check", sql`(amount > 0) OR (note IS NOT NULL)`),
]);

export const messageTemplate = pgTable("message_template", {
	key: text().primaryKey().notNull(),
	body: text().notNull(),
	isEnabled: boolean("is_enabled").default(true).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
});

export const conversation = pgTable("conversation", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	jid: text().notNull(),
	phone: text(),
	memberId: uuid("member_id"),
	displayName: text("display_name"),
	mode: conversationMode().default('bot').notNull(),
	assignedTo: text("assigned_to"),
	unreadCount: integer("unread_count").default(0).notNull(),
	lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
	index("conversation_member_idx").using("btree", table.memberId),
	index("conversation_recent_idx").using("btree", table.lastMessageAt.desc().nullsLast()),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [member.id],
			name: "conversation_member_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.assignedTo],
			foreignColumns: [user.id],
			name: "conversation_assigned_to_fkey"
		}),
	unique("conversation_jid_key").on(table.jid),
	check("conversation_unread_count_check", sql`unread_count >= 0`),
]);

export const message = pgTable("message", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	conversationId: uuid("conversation_id").notNull(),
	direction: messageDirection().notNull(),
	source: messageSource().notNull(),
	sentBy: text("sent_by"),
	body: text().notNull(),
	status: messageStatus().notNull(),
	waMessageId: text("wa_message_id"),
	dedupeKey: text("dedupe_key"),
	sendAfter: timestamp("send_after", { withTimezone: true }).defaultNow().notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true }),
	attempts: smallint().default(0).notNull(),
	error: text(),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	sentAt: timestamp("sent_at", { withTimezone: true }),
}, (table) => [
	index("message_outbox_idx").using("btree", table.sendAfter).where(sql`(status = 'queued'::message_status)`),
	index("message_thread_idx").using("btree", table.conversationId, table.createdAt),
	foreignKey({
			columns: [table.conversationId],
			foreignColumns: [conversation.id],
			name: "message_conversation_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.sentBy],
			foreignColumns: [user.id],
			name: "message_sent_by_fkey"
		}),
	unique("message_conversation_id_wa_message_id_key").on(table.conversationId, table.waMessageId),
	unique("message_dedupe_key_key").on(table.dedupeKey),
	check("message_check", sql`(direction = 'in'::message_direction) = (source = 'member'::message_source)`),
	check("message_check1", sql`(direction = 'in'::message_direction) = (status = 'received'::message_status)`),
]);

export const visit = pgTable("visit", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	memberId: uuid("member_id"),
	guestName: text("guest_name"),
	purpose: text(),
	visitedAt: timestamp("visited_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
	index("visit_time_idx").using("btree", table.visitedAt),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [member.id],
			name: "visit_member_id_fkey"
		}),
	check("visit_check", sql`(member_id IS NOT NULL) OR (guest_name IS NOT NULL)`),
]);

export const stockOpname = pgTable("stock_opname", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: text().notNull(),
	shelfId: uuid("shelf_id"),
	status: opnameStatus().default('open').notNull(),
	startedBy: text("started_by").notNull(),
	startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
	closedAt: timestamp("closed_at", { withTimezone: true }),
}, (table) => [
	foreignKey({
			columns: [table.shelfId],
			foreignColumns: [shelf.id],
			name: "stock_opname_shelf_id_fkey"
		}),
	foreignKey({
			columns: [table.startedBy],
			foreignColumns: [user.id],
			name: "stock_opname_started_by_fkey"
		}),
]);

export const notification = pgTable("notification", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: text("user_id").notNull(),
	title: text().notNull(),
	body: text(),
	href: text(),
	readAt: timestamp("read_at", { withTimezone: true }),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
	index("notification_user_idx").using("btree", table.userId, table.createdAt.desc().nullsFirst()),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "notification_user_id_fkey"
		}).onDelete("cascade"),
]);

export const auditLog = pgTable("audit_log", {
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
	userId: text("user_id"),
	action: text().notNull(),
	entity: text().notNull(),
	entityId: text("entity_id").notNull(),
	data: jsonb(),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
	index("audit_entity_idx").using("btree", table.entity, table.entityId),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "audit_log_user_id_fkey"
		}),
]);

export const bookAuthor = pgTable("book_author", {
	bookId: uuid("book_id").notNull(),
	authorId: uuid("author_id").notNull(),
	position: smallint().default(1).notNull(),
}, (table) => [
	index("book_author_author_idx").using("btree", table.authorId),
	foreignKey({
			columns: [table.bookId],
			foreignColumns: [book.id],
			name: "book_author_book_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.authorId],
			foreignColumns: [author.id],
			name: "book_author_author_id_fkey"
		}),
	primaryKey({ columns: [table.bookId, table.authorId], name: "book_author_pkey"}),
]);

export const stockOpnameScan = pgTable("stock_opname_scan", {
	opnameId: uuid("opname_id").notNull(),
	copyId: uuid("copy_id").notNull(),
	scannedBy: text("scanned_by").notNull(),
	scannedAt: timestamp("scanned_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.scannedBy],
			foreignColumns: [user.id],
			name: "stock_opname_scan_scanned_by_fkey"
		}),
	foreignKey({
			columns: [table.opnameId],
			foreignColumns: [stockOpname.id],
			name: "stock_opname_scan_opname_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.copyId],
			foreignColumns: [bookCopy.id],
			name: "stock_opname_scan_copy_id_fkey"
		}),
	primaryKey({ columns: [table.opnameId, table.copyId], name: "stock_opname_scan_pkey"}),
]);
