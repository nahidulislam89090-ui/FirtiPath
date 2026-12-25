# Firti Path: Website PRD (MVP)

Replaces `PROJECT.md`. Where this differs from the frontend specification v1.1 PDF, this file wins.

## 1. Problem and goal
Trucks often drive back empty, and customers pay more than they need to for transport.
Goal: match a truck with a load on the same route and date, ending in a delivered booking.

**Edge:** other apps, such as Truck Lagbe, already let customers post loads for bids. Firti Path focuses on **return trips** and shows matches automatically.

**Launch focus:** the Dhaka–Rajshahi corridor, both directions. Other districts work but are not promoted.

## 2. Users
| Role | Needs |
|------|-------|
| Owner (or owner-driver) | Fill the return trip quickly, know who the customer is |
| Customer | Find a cheaper truck they can trust |
| Admin | Verify trucks, block bad users |

One phone number has one role. Most users are on low-end phones.

## 3. Features

### 3.1 Account
- Phone + OTP login. Choose owner or customer once. Name and district.
- Owner adds a truck (type, open or covered, plate, capacity, photo) and documents (NID, license, registration, fitness).
- Admin approves or rejects with a reason.

### 3.2 Two kinds of post
| | Truck post ("ট্রাক আছে") | Load post ("মাল আছে") |
|--|--|--|
| By | Owner | Customer |
| Fields | From, to, date and time, truck, minimum price, note | From, to, date, cargo type, weight, budget, note |
| Return trip | Marked as "ফিরতি ট্রিপ" (yes by default) | Not applicable |

Authors can edit or cancel an open post. Editing rejects its pending offers.

### 3.3 Find and match
- List and search by from, to and date. Return trips sort first. Owners search and see load posts only; customers search and see truck posts only (enforced on the server). Admins can see both.
- Each post shows matches of the opposite type: same from and to district, date within 1 day, weight within capacity.

### 3.4 Offer and booking
- Customer offering on a truck post gives cargo, weight, pickup and drop address, contacts and price.
- Owner offering on a load post picks an approved truck and gives a price. After acceptance the customer adds addresses and contacts.
- The post author accepts or rejects. A rejected sender may offer again. No counter-offer rounds.
- Accepting creates one booking, closes the post and rejects other offers.
- A truck can have only one active booking (accepted to delivered) per date.
- Phone numbers and exact addresses appear only to the two parties, after acceptance.

### 3.5 After booking
- Status: accepted → picked up → in transit → delivered (owner) → completed (customer confirms, or automatically after 24 hours).
- Either side can cancel before pickup, with a reason. The post is then cancelled.
- From pickup onwards, the booking page shows a call button for the support number.
- Both rate once (1–5 stars, optional comment).
- Payment is cash on delivery.

### 3.6 Notifications and admin
- In-app list: new offer, accepted, rejected, status change, cancel.
- Admin: verification queue, user list with block, view posts and bookings.
- Blocking a user hides their posts and cancels their pending offers.
- Support phone number, Terms and Privacy pages.

## 4. Pages
| Page | Path |
|------|------|
| Home: search and "post" buttons | `/` |
| Login and onboarding | `/login`, `/onboarding` |
| Posts list and filters | `/posts` |
| Post detail, matches, offers | `/posts/[id]` |
| New post | `/posts/new` |
| My posts, offers, bookings | `/me` |
| Booking detail and timeline | `/bookings/[id]` |
| Profile, trucks, documents | `/profile` |
| Notifications | `/notifications` |
| Admin | `/admin` |

Login is required to use the site. Signed-out visitors are redirected to `/login` from every page (only `/login`, Terms and Privacy stay public). Signed-in users who have not finished onboarding are redirected to `/onboarding`.

## 5. Data
`users`, `vehicles`, `documents`, `posts` (type: truck or load), `offers`, `bookings`, `booking_events`, `ratings`, `notifications`.

## 6. Rules enforced on the server
- Two simultaneous accepts never create two bookings for one post.
- Two simultaneous accepts never give one truck two active bookings on the same date.
- Only the opposite role can offer. Unverified owners cannot publish or offer.
- From and to differ. Date is today to 30 days ahead (Asia/Dhaka). Past posts are hidden.
- Price is a whole number, 500–500,000 BDT. Capacity is 0.5–40 tons.
- Offer on a truck post is not below the minimum. Weight is not above capacity.
- Row level security on all tables. Documents are private to the owner and admin.
- Users cannot set the admin role or change their role.
- OTP requests are rate limited.

## 7. Quality
- Mobile-first, Bangla by default with English switch, accepts Bangla and English digits.
- Touch targets at least 48 px, readable in sunlight, colors from the specification.
- Usable on slow networks: small pages, compressed uploads.

### UI: minimal and professional
- Plain backgrounds, one navy primary button per screen. Teal for links, yellow only for small status highlights.
- No gradients, glows, emoji, decorative illustrations or bouncy motion.
- Spacing on a 4 px scale, same radius and height for same controls, one icon set.
- One font (Hind Siliguri), regular and semibold. Body text at least 16 px.
- The route, date and price are the most visible things on a post card.
- Every list has loading, empty and error states. Status shows text, not color alone.
- Short, plain Bangla. No marketing slogans or made-up numbers.

## 8. Stack
Next.js (App Router, TypeScript, Tailwind) and Supabase (Postgres, auth, storage). Keep business rules in the database or API so the later Flutter app can reuse them.

## 9. Build plan
| # | Build | Done when |
|---|-------|-----------|
| 1 | Setup, schema, security rules | A test shows private data cannot be read by others |
| 2 | OTP login, role, profile | Both roles can sign up |
| 3 | Trucks, documents, admin verify and block | An approved owner shows as verified |
| 4 | Posts, search, matching | A matching pair appears on both posts |
| 5 | Offers and booking | Two simultaneous accepts yield one booking |
| 6 | Status, cancel, rating, notifications | Full flow works with two accounts |
| 7 | UI polish, Bangla review, deploy | Full flow works on a real phone at the live URL |

Agent rules: one step at a time, show verification, simplest code that works, ask when unclear.

## 10. Success in the pilot (proposed targets)
- 20 verified trucks and 30 customers on the corridor.
- 30% of posts get at least one offer within 24 hours.
- 20 completed bookings in the first month.

## 11. Not in this version
Online payment, GPS tracking, chat, counter-offer rounds, delivery code, route alerts, repost, share page, disputes, reports, maps, mobile app.

## 12. Open questions
1. Website notifications are only seen when the site is opened. Should new offers and acceptance also go by SMS (costs money)?
2. Which SMS provider for OTP?
3. Final truck and cargo type lists (ask 10–15 owners).
4. How will the business earn later: commission or subscription?
