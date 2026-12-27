# InvoiceFlow

InvoiceFlow turns supplier invoice PDFs into data that a person has checked and can export.

## Language

### Access

**Workspace**:
The space that holds one company's invoices and keeps them separate from every other company's. People share invoices by belonging to the same **Workspace**.
_Avoid_: Account, organization, team

**Owner**:
The one person who manages a **Workspace**'s settings and members. Every **Workspace** has exactly one.
_Avoid_: Admin

**Member**:
A person who belongs to a **Workspace** and works with its invoices but does not manage it.
_Avoid_: Teammate, collaborator

**Suspended**:
The state of a **Member** whose access to the **Workspace** the **Owner** has stopped but can restore. The person still holds a place in the **Workspace**.
_Avoid_: Blocked, disabled, removed

**Invitation**:
An offer, sent by an **Owner** to an email address, to join one specific **Workspace**.
_Avoid_: Invite link, magic link

**Confirmed email**:
An email address whose holder has proved they receive its mail by using a link sent to it. Uploading a **Source file** and sending an **Invitation** require one.
_Avoid_: Verified email, activated account

### Invoices

**Invoice**:
A supplier's request for payment, held in a **Workspace** as extracted data together with its **Source file**. One **Source file** contains exactly one **Invoice**.
_Avoid_: Bill, document

**Source file**:
The original PDF a person uploaded. It never changes.
_Avoid_: Attachment, original document

**Extraction**:
The automatic reading of a **Source file** into invoice data.
_Avoid_: Parsing, recognition, OCR

**Needs review**:
The state of an **Invoice** that a person must look at before it can be approved, because a check raised a doubt or approved data has changed.
_Avoid_: Flagged, pending

**Ready**:
The state of an **Invoice** whose automatic checks passed but which no person has confirmed.
_Avoid_: Valid, verified

**Approval**:
A person's confirmation that an **Invoice**'s current data is correct. Changing the data afterwards calls for a new **Approval**.
_Avoid_: Validation, sign-off

**Payment status**:
Whether an **Invoice** has been paid, as set by a person. It is independent of **Approval** and **Export**.
_Avoid_: Invoice status

### Vendors

**Vendor**:
A supplier that issues invoices to a **Workspace**. All invoices from the same supplier belong to one **Vendor**.
_Avoid_: Supplier, seller, contractor

**Vendor merge**:
A person's decision that two **Vendors** are the same supplier, leaving one of them with all the invoices.
_Avoid_: Deduplication

### Money and exports

**Invoice currency**:
The currency printed on the **Invoice**. Its amounts always stay in this currency.
_Avoid_: Original currency

**Workspace currency**:
The currency in which a **Workspace** sees totals across several invoices.
_Avoid_: Default currency, base currency

**Export**:
A CSV file produced from approved invoices at one moment. It never changes afterwards.
_Avoid_: Report, download

**Export mark**:
The record on an **Invoice** that it was included in an **Export**, and whether its data has changed since. It stands beside the invoice's state and does not replace it.
_Avoid_: Exported status
