import { ChangeDetectionStrategy, Component } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { defaultCatalog, ParergonMessage, provideParergon } from "@parergon/angular";
import { agentCatalog } from "@parergon/angular/agents";
import { extraCatalog } from "@parergon/angular/extras";
import { businessCatalog, designCatalog } from "@parergon/angular/packs";
import "./styles.js";
import { actions, samples, url } from "./samples.js";

const theme = new URLSearchParams(location.search).get("theme") === "dark" ? "dark" : "light";
@Component({
  selector: "look-root",
  imports: [ParergonMessage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@for (s of samples; track s.name) {<section [attr.data-name]="s.name"><parergon-message [message]="s.message" [data]="s.data" mode="planned" /></section>}`,
})
class Look {
  readonly samples = samples;
}
void bootstrapApplication(Look, { providers: [provideParergon({ theme, motion: "none", actions, urlPolicy: url, catalog: { ...defaultCatalog, ...extraCatalog, ...businessCatalog, ...designCatalog, ...agentCatalog } })] });
