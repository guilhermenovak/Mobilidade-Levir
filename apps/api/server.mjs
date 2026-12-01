import http from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { readConfig } from "./config.mjs";
import {
  createStore,
  id,
  hashPassword,
  verifyPassword,
  publicUser,
} from "./store.mjs";
import {
  AppError,
  ensure,
  text,
  coords,
  quote,
  activeRide,
  availableRide,
  requestRide,
  acceptRide,
  transitionRide,
} from "./domain.mjs";

export function createApp({
  dataPath = resolve("data/local.json"),
  webPath,
  config = { backend: "demo", phoneAuthEnabled: false },
} = {}) {
  const store = config.backend === "demo" ? createStore(dataPath) : null;
  const sessions = new Map();
  const attempts = new Map();
  const dist = resolve(
    webPath || fileURLToPath(new URL("../web/dist/", import.meta.url)),
  );
  const send = (res, status, value) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(value));
  };
  async function body(req) {
    let content = "";
    for await (const chunk of req) {
      content += chunk;
      ensure(content.length < 32768, "Requisição muito grande.", 413);
    }
    try {
      return content ? JSON.parse(content) : {};
    } catch {
      throw new AppError("JSON inválido.");
    }
  }
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      const path = url.pathname;
      if (!path.startsWith("/api/")) {
        ensure(req.method === "GET", "Método inválido.", 405);
        let file = resolve(dist, `.${decodeURIComponent(path)}`);
        ensure(
          file === dist || file.startsWith(dist + sep),
          "Acesso negado.",
          403,
        );
        if (!existsSync(file) || statSync(file).isDirectory())
          file = resolve(dist, "index.html");
        ensure(
          existsSync(file),
          "Execute npm run build ou use npm run dev.",
          404,
        );
        const types = {
          ".html": "text/html; charset=utf-8",
          ".js": "text/javascript",
          ".css": "text/css",
          ".svg": "image/svg+xml",
        };
        res.writeHead(200, {
          "Content-Type": types[extname(file)] || "application/octet-stream",
          "Cache-Control": extname(file) === '.html' ? 'no-store' : 'no-cache',
        });
        res.end(readFileSync(file));
        return;
      }
      if (path === "/api/health") {
        send(res, 200, {
          ok: true,
          mode: config.backend === "supabase" ? "supabase" : "local-demo",
        });
        return;
      }
      if (path === "/api/config" && req.method === "GET") {
        send(res, 200, config);
        return;
      }
      ensure(
        config.backend === "demo",
        "Use o cliente Supabase autenticado para acessar os dados. A API demonstrativa está desativada.",
        410,
      );
      const data = store.data;
      if (
        req.method === "POST" &&
        ["/api/auth/login", "/api/auth/register"].includes(path)
      ) {
        const key = req.socket.remoteAddress;
        const rate = attempts.get(key) || {
          count: 0,
          until: Date.now() + 60000,
        };
        if (rate.until < Date.now()) {
          rate.count = 0;
          rate.until = Date.now() + 60000;
        }
        rate.count++;
        attempts.set(key, rate);
        ensure(rate.count <= 30, "Muitas tentativas. Aguarde um minuto.", 429);
        const input = await body(req);
        const email = text(input.email, "E-mail", 254).toLowerCase();
        ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "E-mail inválido.");
        const password = text(input.password, "Senha", 128);
        let user = data.users.find((u) => u.email === email);
        if (path.endsWith("/register")) {
          ensure(!user, "Este e-mail já está cadastrado.", 409);
          ensure(
            password.length >= 8,
            "A senha precisa ter pelo menos 8 caracteres.",
          );
          ensure(
            ["passenger", "driver"].includes(input.role),
            "Perfil inválido.",
          );
          user = {
            id: id(),
            email,
            name: text(input.name, "Nome", 80),
            phone: "",
            role: input.role,
            approved: input.role === "passenger",
            online: false,
            passwordHash: hashPassword(password),
          };
          data.users.push(user);
          store.save();
        } else
          ensure(
            user && verifyPassword(password, user.passwordHash),
            "E-mail ou senha incorretos.",
            401,
          );
        const token = randomBytes(32).toString("hex");
        sessions.set(token, {
          userId: user.id,
          expires: Date.now() + 12 * 3600000,
        });
        send(res, 200, { token, user: publicUser(user) });
        return;
      }
      const token = (req.headers.authorization || "").replace(/^Bearer /, "");
      const session = sessions.get(token);
      ensure(
        session && session.expires > Date.now(),
        "Entre novamente para continuar.",
        401,
      );
      const user = data.users.find((u) => u.id === session.userId);
      ensure(user, "Usuário não encontrado.", 401);
      const admin = () =>
        ensure(
          user.role === "admin",
          "Acesso exclusivo do administrador.",
          403,
        );
      let result;
      if (path === "/api/auth/logout" && req.method === "POST") {
        sessions.delete(token);
        result = { ok: true };
      } else if (path === "/api/state" && req.method === "GET") {
        const rides = data.rides.filter(
          (r) =>
            user.role === "admin" ||
            r.passengerId === user.id ||
            r.driverId === user.id ||
            availableRide(data, user, r),
        );
        // Contato só é exposto entre participantes de uma corrida atribuída.
        const users = data.users
          .filter(
            (u) =>
              user.role === "admin" ||
              u.id === user.id ||
              rides.some(
                (r) =>
                  r.driverId && (r.driverId === u.id || r.passengerId === u.id),
              ),
          )
          .map((u) =>
            user.role === "admin" || u.id === user.id
              ? publicUser(u)
              : {
                  id: u.id,
                  name: u.name,
                  role: u.role,
                  phone: u.phone,
                  lat: u.lat,
                  lng: u.lng,
                },
          );
        const vehicles = data.vehicles.filter(
          (v) =>
            user.role === "admin" ||
            data.rentals.some(
              (r) =>
                r.active &&
                r.vehicleId === v.id &&
                (r.driverId === user.id ||
                  rides.some((ride) => ride.driverId === r.driverId)),
            ),
        );
        result = {
          user: publicUser(user),
          users,
          rides,
          vehicles,
          rentals: data.rentals.filter(
            (r) => user.role === "admin" || r.driverId === user.id,
          ),
          transactions: data.transactions.filter(
            (t) => user.role === "admin" || t.driverId === user.id,
          ),
          mode: "local-demo",
        };
      } else if (path === "/api/profile" && req.method === "PATCH") {
        const input = await body(req);
        const name = text(input.name, "Nome", 80);
        const phone =
          typeof input.phone === "string" ? input.phone.replace(/\D/g, "") : "";
        ensure(
          phone === "" || (phone.length >= 10 && phone.length <= 15),
          "Telefone inválido.",
        );
        Object.assign(user, { name, phone });
        result = publicUser(user);
      } else if (
        path === "/api/driver/availability" &&
        req.method === "PATCH"
      ) {
        ensure(
          user.role === "driver" && user.approved,
          "Motorista ainda não aprovado.",
          403,
        );
        const input = await body(req);
        ensure(typeof input.online === "boolean", "Disponibilidade inválida.");
        if (input.online) Object.assign(user, coords(input));
        user.online = input.online;
        result = publicUser(user);
      } else if (path === "/api/driver/location" && req.method === "PATCH") {
        ensure(
          user.role === "driver" && user.approved,
          "Motorista não autorizado.",
          403,
        );
        Object.assign(user, coords(await body(req)));
        result = { ok: true };
      } else if (path === "/api/quotes" && req.method === "POST") {
        const input = await body(req);
        result = quote(input.origin, input.destination);
      } else if (path === "/api/rides" && req.method === "POST")
        result = requestRide(data, user, await body(req));
      else if (
        /^\/api\/rides\/[^/]+\/(accept|status)$/.test(path) &&
        req.method === "POST"
      ) {
        const [, , , rideId, action] = path.split("/");
        const ride = data.rides.find((r) => r.id === rideId);
        ensure(ride, "Corrida não encontrada.", 404);
        result =
          action === "accept"
            ? acceptRide(data, user, ride)
            : transitionRide(data, user, ride, (await body(req)).status);
      } else if (
        /^\/api\/drivers\/[^/]+\/approval$/.test(path) &&
        req.method === "PATCH"
      ) {
        admin();
        const driver = data.users.find(
          (u) => u.id === path.split("/")[3] && u.role === "driver",
        );
        ensure(driver, "Motorista não encontrado.", 404);
        const input = await body(req);
        ensure(typeof input.approved === "boolean", "Aprovação inválida.");
        ensure(
          !data.rides.some((r) => r.driverId === driver.id && activeRide(r)),
          "Motorista com corrida ativa.",
          409,
        );
        driver.approved = input.approved;
        if (!driver.approved) driver.online = false;
        result = publicUser(driver);
      } else if (path === "/api/vehicles" && req.method === "POST") {
        admin();
        const input = await body(req);
        const plate = text(input.plate, "Placa", 8)
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "");
        ensure(
          /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate),
          "Informe uma placa brasileira válida.",
        );
        ensure(
          !data.vehicles.some((v) => v.plate === plate),
          "Placa já cadastrada.",
          409,
        );
        const year = Number(input.year);
        ensure(
          Number.isInteger(year) &&
            year >= 1990 &&
            year <= new Date().getFullYear() + 1,
          "Ano inválido.",
        );
        result = {
          id: id(),
          plate,
          model: text(input.model, "Modelo", 80),
          year,
          platformOwned: true,
          active: true,
        };
        data.vehicles.push(result);
      } else if (path === "/api/rentals" && req.method === "POST") {
        admin();
        const input = await body(req);
        ensure(
          data.users.some(
            (u) => u.id === input.driverId && u.role === "driver" && u.approved,
          ),
          "Selecione um motorista aprovado.",
        );
        ensure(
          data.vehicles.some((v) => v.id === input.vehicleId && v.active),
          "Veículo inválido.",
        );
        ensure(
          !data.rentals.some(
            (r) =>
              r.active &&
              (r.driverId === input.driverId ||
                r.vehicleId === input.vehicleId),
          ),
          "Motorista ou veículo já possui locação ativa.",
          409,
        );
        ensure(
          Number.isInteger(input.dailyCents) &&
            input.dailyCents > 0 &&
            input.dailyCents <= 100000,
          "Diária inválida.",
        );
        result = {
          id: id(),
          driverId: input.driverId,
          vehicleId: input.vehicleId,
          dailyCents: input.dailyCents,
          active: true,
        };
        data.rentals.push(result);
      } else if (
        /^\/api\/rentals\/[^/]+\/end$/.test(path) &&
        req.method === "POST"
      ) {
        admin();
        const rental = data.rentals.find((r) => r.id === path.split("/")[3]);
        ensure(rental, "Locação não encontrada.", 404);
        ensure(
          !data.rides.some(
            (r) => r.driverId === rental.driverId && activeRide(r),
          ),
          "Não é possível encerrar durante uma corrida.",
          409,
        );
        rental.active = false;
        result = rental;
      } else throw new AppError("Rota não encontrada.", 404);
      if (req.method !== "GET") store.save();
      send(res, 200, result);
    } catch (error) {
      if (!(error instanceof AppError)) console.error(error);
      send(res, error.status || 500, {
        error: error.status ? error.message : "Erro interno. Tente novamente.",
      });
    }
  });
  return server;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const host = process.env.HOST || "127.0.0.1";
  const port = Number(process.env.PORT || 3001);
  const config = readConfig();
  createApp({ config }).listen(port, host, () =>
    console.log(
      `Mobilidade: http://${host}:${port} · backend ${config.backend}`,
    ),
  );
}
