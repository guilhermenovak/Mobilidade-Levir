import {
  randomUUID,
  scryptSync,
  timingSafeEqual,
  randomBytes,
} from "node:crypto";
import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { dirname } from "node:path";

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
export function verifyPassword(password, hash) {
  const [salt, key] = hash.split(":");
  return timingSafeEqual(
    Buffer.from(key, "hex"),
    scryptSync(password, salt, 64),
  );
}
export const id = () => randomUUID();
export const publicUser = ({ passwordHash, ...user }) => user;
export function seed() {
  const passwordHash = hashPassword("demo1234");
  return {
    users: [
      {
        id: "admin-demo",
        name: "Marina Oliveira",
        email: "admin@demo.local",
        phone: "",
        role: "admin",
        approved: true,
        passwordHash,
      },
      {
        id: "passenger-demo",
        name: "Ana Silva",
        email: "passageiro@demo.local",
        phone: "",
        role: "passenger",
        approved: true,
        passwordHash,
      },
      {
        id: "driver-demo",
        name: "Carlos Santos",
        email: "motorista@demo.local",
        phone: "",
        role: "driver",
        approved: true,
        online: true,
        lat: -23.552,
        lng: -46.638,
        passwordHash,
      },
      {
        id: "driver-pending",
        name: "Juliana Costa",
        email: "juliana@demo.local",
        phone: "",
        role: "driver",
        approved: false,
        online: false,
        passwordHash,
      },
    ],
    vehicles: [
      {
        id: "vehicle-demo",
        plate: "DEMO1A23",
        model: "Chevrolet Onix",
        year: 2024,
        platformOwned: true,
        active: true,
      },
    ],
    rentals: [
      {
        id: "rental-demo",
        driverId: "driver-demo",
        vehicleId: "vehicle-demo",
        dailyCents: 8000,
        active: true,
      },
    ],
    rides: [],
    transactions: [],
  };
}
export function createStore(path) {
  let data;
  if (path && existsSync(path)) data = JSON.parse(readFileSync(path, "utf8"));
  else data = seed();
  function save() {
    if (!path) return;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(`${path}.tmp`, JSON.stringify(data, null, 2), "utf8");
    renameSync(`${path}.tmp`, path);
  }
  save();
  return {
    get data() {
      return data;
    },
    save,
  };
}
