# Training request: acceptance criteria

An employee asks for a paid course. Their manager decides. Requests above the budget limit also need the learning
team's approval. Users: Alex (employee, reports to Sam), Sam (manager, reports to Robin), Kim (learning team),
Robin (head of department).

Each line that starts with an id is one criterion. Tests link to it with a tag such as `@TR-01`.

## Submitting a request

- **TR-01** An employee can submit a request with course name, provider, cost and start date.
- **TR-02** Course name, cost and start date are required. When one is missing, the request is not saved and the
  form shows which field is missing.
- **TR-03** Cost must be a positive number and cannot be above 10,000.
- **TR-04** The start date cannot be in the past.
- **TR-05** A new request has the status "Pending manager" and appears in the employee's own list.

## Manager decision

- **TR-06** The employee's manager sees the request in their queue and can approve or reject it.
- **TR-07** Rejecting needs a comment. The employee sees the comment next to the rejected request.
- **TR-08** Nobody can decide on their own request. A manager's own request goes to their manager.

## Budget limit

- **TR-09** After manager approval, a request above 2,000 goes to the learning team with the status
  "Pending learning team".
- **TR-10** After manager approval, a request of 2,000 or less is approved without the learning team.
- **TR-11** The learning team can approve or reject a request that is waiting for them.

## Withdrawing

- **TR-12** The employee can withdraw a request while it is pending. A decided request cannot be withdrawn.

## Notifications

- **TR-13** The employee gets an email when their request is approved or rejected. [manual]
- **TR-14** A request waiting more than 5 working days is highlighted in the approver's queue.
