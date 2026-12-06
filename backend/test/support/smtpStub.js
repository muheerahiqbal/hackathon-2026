import net from "node:net";

export const createSmtpStub = async function () {
  const messages = [];
  const server = net.createServer(function (socket) {
    socket.setEncoding("utf8");
    socket.write("220 sahulat-test.local ESMTP\r\n");

    let buffer = "";
    let dataMode = false;
    let message = "";
    let authStep = "";

    socket.on("data", function (chunk) {
      buffer += chunk;

      while (buffer.includes("\n")) {
        const newline = buffer.indexOf("\n");
        const line = buffer.slice(0, newline).replace(/\r$/, "");
        buffer = buffer.slice(newline + 1);

        if (dataMode) {
          if (line === ".") {
            messages.push(message);
            message = "";
            dataMode = false;
            socket.write("250 2.0.0 Message accepted\r\n");
          } else {
            message += `${line.replace(/^\.\./, ".")}\r\n`;
          }
          continue;
        }

        if (authStep === "username") {
          authStep = "password";
          socket.write("334 UGFzc3dvcmQ6\r\n");
        } else if (authStep === "password") {
          authStep = "";
          socket.write("235 2.7.0 Authenticated\r\n");
        } else if (/^(EHLO|HELO)\b/i.test(line)) {
          socket.write(
            "250-sahulat-test.local\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n"
          );
        } else if (/^AUTH PLAIN(?:\s|$)/i.test(line)) {
          socket.write("235 2.7.0 Authenticated\r\n");
        } else if (/^AUTH LOGIN$/i.test(line)) {
          authStep = "username";
          socket.write("334 VXNlcm5hbWU6\r\n");
        } else if (/^(MAIL FROM:|RCPT TO:)/i.test(line)) {
          socket.write("250 2.1.0 Accepted\r\n");
        } else if (/^DATA$/i.test(line)) {
          dataMode = true;
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (/^QUIT$/i.test(line)) {
          socket.write("221 2.0.0 Bye\r\n");
          socket.end();
        } else {
          socket.write("250 2.0.0 OK\r\n");
        }
      }
    });
  });

  await new Promise(function (resolve, reject) {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  return {
    port: server.address().port,
    messages,
    waitForCount: async function (count, timeout = 5000) {
      const deadline = Date.now() + timeout;
      while (messages.length < count && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      if (messages.length < count) {
        throw new Error(`Timed out waiting for ${count} test emails`);
      }
      return messages;
    },
    close: async function () {
      await new Promise(function (resolve) {
        server.close(resolve);
      });
    },
  };
};
