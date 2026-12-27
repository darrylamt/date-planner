/** The plan's route: the drawn map here (Android, web); RouteMap.ios.tsx is Apple Maps. */
export { DrawnRouteMap as RouteMap } from "./DrawnRouteMap";
/** Where that map puts each stop, for the building screen to land its pins on (RouteMap.ios.tsx has the real map's). */
export { placeStops as pinSpots } from "./DrawnRouteMap";
