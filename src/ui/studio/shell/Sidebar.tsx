/**
 * Left panel (design-system.md §15, UX US-005 §3.3): segmented control Desk / Objects on
 * React Aria Tabs (`tablist` / `tab` / `tabpanel`, arrows change the tab, automatic
 * activation), "Desk" selected on load, "Objects" for the five catalog additions.
 */
import { Tab, TabList, TabPanel, Tabs } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { useGuide } from "../../../state";
import { ObjectLibrary } from "./ObjectLibrary";
import { cx } from "../../components/cx";
import { DeskTab } from "../desk/DeskTab";
import styles from "./Shell.module.css";

export function Sidebar() {
  const { t } = useTranslation();
  const library = useGuide((s) => s.library);
  const tab = useGuide((s) => s.tab);
  return (
    <Tabs
      className={cx(styles.tabs)}
      selectedKey={tab}
      onSelectionChange={(key) => useGuide.setState({ tab: String(key) })}
    >
      <TabList className={cx(styles.segmented)}>
        <Tab id="desk" className={cx(styles.segment)}>
          {t("shell.sidebar.desk")}
        </Tab>
        <Tab id="objects" className={cx(styles.segment)}>
          {t("shell.sidebar.objects")}
        </Tab>
      </TabList>
      <TabPanel id="desk" className={cx(styles.tabPanel)}>
        <DeskTab />
      </TabPanel>
      <TabPanel id="objects" className={cx(styles.objects)}>
        <ObjectLibrary key={library} />
      </TabPanel>
    </Tabs>
  );
}
