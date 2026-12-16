# Navigation rules
- Typed document scope excludes actual costs and other companies' labor; fixed-price General Contractor sheets hide item breakdowns, and totals use the saved submission/final approval, because printing must not disclose private costs or imply a changed approved price.
- Invoice links use invoiceDetailHref to select a record inside its project invoice section; InvoicesTab opens only records returned by its existing project-scoped authorized read, so dashboard links and reload preserve selection without expanding access.
- Invoice paid state and payment fields change only through the record/confirm/correct payment RPCs (a row trigger rejects direct edits) and each writes invoice_payment_events, because sent and received are separate facts owned by different companies.
