export default function Insights({ facility }: { facility?: boolean }) {
  return (
    <footer>
      <details>
        <summary>How it works &amp; sources</summary>
        {facility ? (
          <p>
            Municipal property tickets match a Green P address. They cannot
            identify a stall, garage level or reason for the ticket.
          </p>
        ) : (
          <>
            <p>
              Historical trends compares blocks by how many days had at least
              one ticket for unpaid parking in 2022–25. The five levels group blocks into fifths. A
              block needs at least 30 tickets of this kind, including one in
              2025.
            </p>
            <p>
              My parking stay estimates ticketing frequency for your stay
              using the month, weekday, start time, duration and 2025 ticket
              history. It requires 30 tickets for unpaid parking in 2025. Levels use a
              common reference of short daytime stays. A gray block has
              insufficient data.
            </p>
            <p>
              Comparable days match your weekday, start time and stay length.
              Overnight stays count once on the arrival date. Hours use Toronto
              wall time. The table and chart always cover all hours.
            </p>
            <p>
              Data reliability reflects how much ticket history we have. Medium needs four
              ticketing days in at least two years including 2024 or 2025. High
              needs ten days across at least three years including 2025. Other
              rated blocks show low. We don’t observe patrols or unpaid stays.
              Check signs for fees and overnight restrictions.
            </p>
          </>
        )}
        <a href="https://open.toronto.ca/open-data-licence/">
          Contains information licensed under the Open Government Licence –
          Toronto
        </a>{" "}
        · Parking Tickets and Toronto Centreline
      </details>
    </footer>
  );
}
