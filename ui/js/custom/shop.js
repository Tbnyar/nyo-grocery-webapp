$(function () {
    var categoryRules = [
        { cat: "fruits",     keys: ["banana", "apple", "orange", "mango", "pear", "grapes", "strawberry"] },
        { cat: "vegetables", keys: ["onion", "cabbage", "carrot", "potato", "tomato", "cucumber", "lettuce", "peas", "garlic", "brocoli", "broccoli"] },
        { cat: "dairy",      keys: ["milk", "egg", "yogurt", "cheese", "butter", "cream"] },
        { cat: "meat",       keys: ["beef", "chicken", "pork", "sausage", "fish", "mutton"] },
        { cat: "bakery",     keys: ["bread", "rice", "pasta", "biscuit", "cake", "flour", "noodle"] },
        { cat: "pantry",     keys: ["ketchup", "beans", "oil", "coffee", "tea", "chocolate", "salt", "sugar", "honey"] },
        { cat: "drinks",     keys: ["water", "juice", "soda", "cola"] },
        { cat: "household",  keys: ["eraser", "soap", "cleaner", "paper", "tissue"] }
    ];

    var imageMap = [
        { keys: ["greek yogurt", "yogurt"],           file: "yogurt.jpg" },
        { keys: ["whole milk"],                     file: "milk.jpg" },
        { keys: ["milk"],                           file: "milk.jpg" },
        { keys: ["banana"],                         file: "banana.jpg" },
        { keys: ["red apples", "apples"],           file: "apples.jpg" },
        { keys: ["onions"],                         file: "onions.jpg" },
        { keys: ["cabbage"],                        file: "cabbage.jpg" },
        { keys: ["carrots"],                        file: "carrots.jpg" },
        { keys: ["potatoes", "potato"],             file: "potatos.jpg" },
        { keys: ["tomatoes", "tomato"],             file: "Tomatoes.jpg" },
        { keys: ["cucumber"],                       file: "Cucumber.jpg" },
        { keys: ["lettuce"],                        file: "Lettuce-Iceberg.jpg" },
        { keys: ["wholemeal bread", "bread"],       file: "wholemeal-bread.jpg" },
        { keys: ["orange juice", "orangejuice"],    file: "orangejuice.jpg" },
        { keys: ["pasta"],                          file: "Pasta-Penne.jpg" },
        { keys: ["baked beans", "beans"],           file: "Baked-Beans.jpg" },
        { keys: ["tea bags", "tea"],                file: "Tea-Bags.jpg" },
        { keys: ["mineral water", "water"],         file: "water.jpg" },
        { keys: ["cheddar biscuits", "biscuits"],   file: "Cheddar-Biscuits.jpg" },
        { keys: ["beef"],                           file: "Beef.jpg" },
        { keys: ["cheddar cheese", "cheese"],       file: "Cheese.jpg" },
        { keys: ["salted butter", "butter"],        file: "Salted-Butter.jpg" },
        { keys: ["instant coffee", "coffee"],       file: "Coffee.jpg" },
        { keys: ["dark chocolate", "chocolate"],    file: "Chocolate.jpg" },
        { keys: ["ketchup"],                        file: "Ketchup.jpg" },
        { keys: ["olive oil"],                      file: "Olive-Oil.jpg" },
        { keys: ["sunflower oil", "oil"],           file: "oil.jpg" },
        { keys: ["pork sausages", "sausage"],       file: "Pork-Sausages.jpg" },
        { keys: ["frozen peas", "peas"],            file: "peas.jpg" },
        { keys: ["basmati rice", "rice"],           file: "Basmati-Rice.jpg" },
        { keys: ["chicken breast", "chicken"],      file: "chickenbreast.jpg" },
        { keys: ["eggs", "egg"],                    file: "eggs.jpg" },
        { keys: ["eraser"],                         file: "eraser.jpg" },
        { keys: ["brocoli", "broccoli"],            file: "broccoli.jpg" }
    ];

    var activeCategory = "all";
    var searchTerm = "";

    function getCategory(name) {
        var lower = String(name || "").toLowerCase();
        for (var i = 0; i < categoryRules.length; i++) {
            for (var j = 0; j < categoryRules[i].keys.length; j++) {
                if (lower.indexOf(categoryRules[i].keys[j]) !== -1) return categoryRules[i].cat;
            }
        }
        return "household";
    }

    function findLocalImage(name) {
        var lower = String(name || "").toLowerCase();
        for (var i = 0; i < imageMap.length; i++) {
            for (var j = 0; j < imageMap[i].keys.length; j++) {
                if (lower.indexOf(imageMap[i].keys[j]) !== -1) return imageMap[i].file;
            }
        }
        return null;
    }

    function escapeHtmlAttr(str) {
        return String(str == null ? "" : str)
            .replace(/&/g, "&amp;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
    }

    function formatPriceKs(amount) {
        if (typeof formatKs === "function") return formatKs(amount);
        var num = parseFloat(amount);
        return (isNaN(num) ? 0 : Math.round(num)) + " Ks";
    }

    function applyFilter() {
        var visibleCount = 0;
        $("#shopGrid .product-card").each(function () {
            var card = $(this);
            var name = String(card.data("name") || "").toLowerCase();
            var cat = card.data("cat");
            var matchCat = (activeCategory === "all" || cat === activeCategory);
            var matchSearch = (!searchTerm || name.indexOf(searchTerm) !== -1);
            if (matchCat && matchSearch) {
                card.removeClass("card-hidden");
                visibleCount++;
            } else {
                card.addClass("card-hidden");
            }
        });

        if (visibleCount === 0) {
            if ($("#noResultsMsg").length === 0) {
                $("#shopGrid").append('<div class="no-results" id="noResultsMsg">No products found.</div>');
            }
        } else {
            $("#noResultsMsg").remove();
        }
    }

    var productUrl = (typeof productListApiUrl !== "undefined" && productListApiUrl)
        ? productListApiUrl
        : "/getProducts";

    $.get(productUrl)
        .done(function (response) {
            var list = Array.isArray(response) ? response : ((response && response.products) || []);
            if (!list.length) {
                $("#shopGrid").html('<div class="no-results">No products found.</div>');
                return;
            }

            var grid = "";
            var localFallback = "images/nyo-favicon.svg";

            $.each(list, function (index, product) {
                var isRecommended = parseFloat(product.price_per_unit) >= 20;

                var imgSrc = "";
                if (product.image_url && product.image_url.length > 0) {
                    imgSrc = product.image_url;
                } else {
                    var localFile = findLocalImage(product.name);
                    if (localFile) imgSrc = "images/" + localFile;
                }

                if (!imgSrc) imgSrc = localFallback;

                var safeName = escapeHtmlAttr(product.name);
                var safeImgSrc = escapeHtmlAttr(imgSrc);
                var safeUom = escapeHtmlAttr(product.uom_name || "");

                grid += '<div class="product-card" data-name="' + safeName + '" data-cat="' + getCategory(product.name) + '">' +
                    '<img src="' + safeImgSrc + '" alt="' + safeName + '" onerror="this.onerror=null;this.src=\'images/nyo-favicon.svg\';">' +
                    (isRecommended ? '<div class="recommended-badge">Recommended</div>' : '') +
                    '<div class="product-name">' + safeName + '</div>' +
                    '<div class="product-price">' + escapeHtmlAttr(formatPriceKs(product.price_per_unit)) + (safeUom ? ' / ' + safeUom : '') + '</div>' +
                '</div>';
            });

            $("#shopGrid").html(grid);
            applyFilter();
        })
        .fail(function () {
            $("#shopGrid").html('<div class="no-results">Unable to load products from API.</div>');
        });

    $(document).on("click", ".category-item", function () {
        $(".category-item").removeClass("active");
        $(this).addClass("active");
        activeCategory = $(this).data("category");
        applyFilter();
    });

    $("#searchInput").on("input", function () {
        searchTerm = $(this).val().trim().toLowerCase();
        if (searchTerm.length > 0) $("#clearSearchBtn").addClass("show");
        else $("#clearSearchBtn").removeClass("show");
        applyFilter();
    });

    $("#clearSearchBtn").on("click", function () {
        $("#searchInput").val("");
        searchTerm = "";
        $(this).removeClass("show");
        applyFilter();
        $("#searchInput").focus();
    });

    $("#toggleSidebarBtn").on("click", function () {
        $("#shopSidebar").toggleClass("collapsed");
    });
});