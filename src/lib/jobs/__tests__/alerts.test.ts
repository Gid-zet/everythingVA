import { describe, expect, it } from "vitest";
import { alertJobUrl, alertSite, alertText, mentions, socialPost } from "../alerts";

describe("job-alert emails", () => {
  it("recognises alerts, not other mail from the same sites", () => {
    expect(alertSite("jobalerts-noreply@linkedin.com", "“hr manager”: Acme - HR Manager and more")).toBe("LinkedIn");
    expect(alertSite("jobs-listings@linkedin.com", "New jobs similar to HR Manager")).toBe("LinkedIn");
    expect(alertSite("messages-noreply@linkedin.com", "Ama sent you a job")).toBeNull();
    expect(alertSite("jobs-noreply@linkedin.com", "Ama, your application was sent to Acme")).toBeNull();
    expect(alertSite("alert@indeed.com", "12 new hr manager jobs in Accra")).toBe("Indeed");
    expect(alertSite("noreply@indeed.com", "Your password was changed")).toBeNull();
    expect(alertSite("jobalerts@linkedin.com.evil.net", "New jobs")).toBeNull();
  });
  it("cleans job links and refuses everything else", () => {
    expect(alertJobUrl("https://www.linkedin.com/comm/jobs/view/4012345678/?trackingId=a&amp;refId=b", "LinkedIn")).toBe("https://www.linkedin.com/jobs/view/4012345678");
    expect(alertJobUrl("https://gh.linkedin.com/jobs/view/hr-manager-at-acme-4012345678", "LinkedIn")).toBe("https://www.linkedin.com/jobs/view/4012345678");
    expect(alertJobUrl("https://www.linkedin.com/comm/in/someone", "LinkedIn")).toBeNull();
    expect(alertJobUrl("https://uk.indeed.com/rc/clk/dl?jk=0a1b2c3d4e5f6789&amp;from=ja", "Indeed")).toBe("https://uk.indeed.com/viewjob?jk=0a1b2c3d4e5f6789");
    expect(alertJobUrl("https://on.jobbank.gc.ca/jobsearch/jobposting/50981679;jsessionid=1?source=alert", "Job Bank Canada")).toBe("https://www.jobbank.gc.ca/jobsearch/jobposting/50981679");
    expect(alertJobUrl("https://evil.net/jobs/view/4012345678", "LinkedIn")).toBeNull();
    expect(alertJobUrl("javascript:alert(1)", "Indeed")).toBeNull();
    expect(alertJobUrl("https://www.indeed.com/account/unsubscribe?x=1", "Indeed")).toBeNull();
  });
  it("numbers each job once", () => {
    const html = `<a href="https://www.linkedin.com/comm/jobs/view/4012345678/?t=1"><img src="x"></a>
      <a class="t" href='https://www.linkedin.com/comm/jobs/view/4012345678/?t=2'>HR Manager</a><p>Acme · Accra (Remote)</p>
      <a href="https://www.linkedin.com/comm/jobs/view/4099999999/">Recruiter</a><p>Beta</p>
      <a href="https://www.linkedin.com/comm/psettings/unsubscribe">Unsubscribe</a>`;
    const { text, links } = alertText(html, "LinkedIn");
    expect(links).toEqual(["https://www.linkedin.com/jobs/view/4012345678", "https://www.linkedin.com/jobs/view/4099999999"]);
    expect(text).toMatch(/HR Manager \[1\]\s+Acme · Accra \(Remote\)/);
    expect(text).toMatch(/Recruiter \[2\]/);
    expect(text).not.toContain("[3]");
  });
});

describe("public posts", () => {
  it("keeps single posts only", () => {
    expect(socialPost("https://gh.linkedin.com/posts/ama_hiring-hr-activity-123-abc?utm_source=x")).toEqual({ network: "LinkedIn", url: "https://www.linkedin.com/posts/ama_hiring-hr-activity-123-abc" });
    expect(socialPost("https://twitter.com/acme/status/123?s=20")).toEqual({ network: "X", url: "https://x.com/acme/status/123" });
    expect(socialPost("https://www.instagram.com/acme/p/Cx_1-a/")).toEqual({ network: "Instagram", url: "https://www.instagram.com/p/Cx_1-a" });
    for (const u of ["https://www.linkedin.com/in/ama", "https://x.com/acme", "https://www.instagram.com/explore/tags/jobs", "https://netflix.com/a/status/1", "nope"]) expect(socialPost(u)).toBeNull();
  });
  it("checks titles against the text", () => {
    expect(mentions("We're hiring an HR Manager in Accra", "HR Manager")).toBe(true);
    expect(mentions("Coffee this morning", "HR Manager")).toBe(false);
  });
});
